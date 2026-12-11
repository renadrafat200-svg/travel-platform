import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model, QueryFilter, Types } from 'mongoose';
import Stripe from 'stripe';
import { PaginationQueryDto, paginate } from '../common/dto/pagination-query.dto';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { assertOwnerOrAdmin } from '../common/utils/ownership';
import { PLATFORM_CURRENCY } from '../config/platform.constants';
import { FlightBookingChangesService } from '../flight-bookings/flight-booking-changes.service';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import {
  BookingStatus,
  FlightBooking,
  RefundStatus,
} from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBookingsService } from '../hotel-bookings/hotel-bookings.service';
import {
  HotelBooking,
  HotelBookingStatus,
  HotelRefundStatus,
} from '../hotel-bookings/schemas/hotel-booking.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { Payment, PaymentDocument, PaymentStatus } from './schemas/payment.schema';
import { BookingType } from './schemas/policy-acceptance.schema';
import { Refund, RefundDocument, RefundRecordStatus } from './schemas/refund.schema';
import { StripeService, toCents } from './stripe.service';

const round2 = (n: number) => Math.round(n * 100) / 100;

interface RefundableBooking {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  reference: string;
  status: string;
  cancelledBy?: string;
  refundAmount?: number;
  refundStatus: string;
  paymentReference?: string;
}

/**
 * PAY-03: refunds through the Stripe Refunds API.
 * The booking modules set refundStatus "pending" + refundAmount when a paid booking is cancelled
 * (user: the provider's tiers; airline/hotel: 100%). This service picks those up (right away via
 * refundBooking(), and every 30 seconds as a safety net), refunds on Stripe, records a Refund and
 * moves the booking to refunded / failed. Stripe's refund webhooks finish refunds that start pending.
 */
@Injectable()
export class RefundsService implements OnModuleInit {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    @InjectModel(Refund.name) private readonly refundModel: Model<Refund>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(FlightBooking.name) private readonly flightBookingModel: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookingModel: Model<HotelBooking>,
    private readonly stripeService: StripeService,
    private readonly flightBookings: FlightBookingsService,
    private readonly hotelBookings: HotelBookingsService,
    private readonly notifications: NotificationsService,
    private readonly flightChanges: FlightBookingChangesService,
  ) {}

  /** FLT-27 (optional): a change to a cheaper flight refunds the fare difference right away */
  onModuleInit() {
    this.flightChanges.onFareRefundDue((bookingId) => this.refundFareDifferences(bookingId));
  }

  // =====================================================================================
  // Refunding cancelled bookings
  // =====================================================================================

  /**
   * Refunds one cancelled booking (refundStatus "pending", refundAmount > 0). Safe to call twice:
   * a payment is refunded at most once. Returns the Refund, or null if there is nothing to refund.
   */
  async refundBooking(type: BookingType, bookingId: string | Types.ObjectId) {
    const booking = await this.loadBooking(type, bookingId);
    if (!booking || booking.status !== 'cancelled' || booking.refundStatus !== 'pending') return null;
    const amount = booking.refundAmount ?? 0;
    if (amount <= 0) return null;
    if (!booking.paymentReference) {
      this.logger.warn(`${type} booking ${booking.reference} needs a refund but has no payment reference`);
      return null;
    }
    const payment = await this.paymentModel.findOne({ stripePaymentId: booking.paymentReference }).exec();
    if (!payment) {
      this.logger.warn(`No payment ${booking.paymentReference} found for ${type} booking ${booking.reference}`);
      return null;
    }
    const reason = booking.cancelledBy === 'user' || booking.cancelledBy === 'admin'
      ? 'user_cancellation'
      : 'provider_cancellation';
    const extra = type === BookingType.FLIGHT ? await this.changeRefundSources(booking._id, payment) : null;
    if (!extra) return this.issue(payment, Math.min(amount, payment.amount), reason, booking.reference);

    // FLT-27 (optional): the booking was changed with fare differences. The refund comes first from the
    // original payment (minus fare differences already refunded from it), then from the payments that
    // paid higher fares, so the total refunded never exceeds what was paid.
    let remaining = round2(amount);
    let first: RefundDocument | null = null;
    for (const [p, available] of extra) {
      if (remaining <= 0) break;
      const part = round2(Math.min(remaining, available));
      if (part <= 0) continue;
      const refund = await this.issue(p, part, reason, booking.reference);
      first ??= refund;
      remaining = round2(remaining - part);
    }
    return first;
  }

  /**
   * FLT-27: where the money of a changed flight booking came from. Null when the booking had no
   * fare differences (then the refund works exactly as before: one refund of the original payment).
   */
  private async changeRefundSources(bookingId: Types.ObjectId, original: PaymentDocument) {
    const b = await this.flightBookingModel.findById(bookingId, { changes: 1 }).lean().exec();
    const changes = (b?.changes ?? []).filter((c) => c.fareDifference);
    if (changes.length === 0) return null;
    const refundedFromOriginal = changes
      .filter((c) => (c.fareDifference ?? 0) < 0 && c.refundStatus !== 'failed')
      .reduce((sum, c) => sum - (c.fareDifference ?? 0), 0);
    const changePayments = await this.paymentModel
      .find({ bookingType: BookingType.FLIGHT, booking: bookingId, purpose: 'change', status: PaymentStatus.SUCCEEDED })
      .sort({ createdAt: 1 })
      .exec();
    return [
      [original, round2(original.amount - refundedFromOriginal)] as const,
      ...changePayments.map((p) => [p, p.amount] as const),
    ];
  }

  // =====================================================================================
  // FLT-27 (optional): refunds of a lower fare after a flight change
  // =====================================================================================

  /** Refunds every fare difference of this booking still waiting ("pending"). Safe to call twice. */
  async refundFareDifferences(bookingId: string | Types.ObjectId): Promise<number> {
    if (!this.stripeService.isConfigured) return 0;
    const booking = await this.flightBookingModel.findById(bookingId).exec();
    if (!booking?.paymentReference) return 0;
    let count = 0;
    for (const [i, change] of (booking.changes ?? []).entries()) {
      const amount = -(change.fareDifference ?? 0);
      if (change.refundStatus !== 'pending' || amount <= 0) continue;
      const firstTime = !change.refundReference;
      try {
        const r = await this.stripeService.stripe.refunds.create(
          {
            payment_intent: booking.paymentReference,
            amount: toCents(amount),
            metadata: { kind: 'fare-difference', bookingId: booking._id.toString(), changeIndex: String(i) },
          },
          { idempotencyKey: `fare-diff-${booking._id.toString()}-${i}` },
        );
        await this.setFareRefundStatus(booking._id, i, this.statusOf(r), r.id);
        if (firstTime) {
          await this.notifications.notify(
            booking.user,
            NotificationType.REFUND_ISSUED,
            'Fare difference refunded',
            `Your flight change on booking ${booking.reference} made the fare ${amount} ${booking.currency} cheaper. ` +
              'That amount was refunded to your card.',
            { bookingType: 'flight', bookingId: booking._id.toString(), reference: booking.reference },
          );
        }
        count++;
      } catch (err) {
        this.logger.error(`Fare difference refund for booking ${booking.reference} failed`, err as Error);
        // A refusal by Stripe is final; a network problem is retried by the job
        if ((err as { type?: string }).type === 'StripeInvalidRequestError') {
          await this.setFareRefundStatus(booking._id, i, RefundRecordStatus.FAILED);
        }
      }
    }
    return count;
  }

  /** Safety net for fare differences that could not be refunded right away */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async refundPendingFareDifferences(): Promise<number> {
    if (!this.stripeService.isConfigured) return 0;
    const due = await this.flightBookingModel
      .find({ changes: { $elemMatch: { refundStatus: 'pending', fareDifference: { $lt: 0 } } } }, { _id: 1 })
      .limit(50)
      .lean()
      .exec();
    let count = 0;
    for (const { _id } of due) count += await this.refundFareDifferences(_id);
    return count;
  }

  private async setFareRefundStatus(bookingId: Types.ObjectId, index: number, status: RefundRecordStatus, reference?: string) {
    const value = status === RefundRecordStatus.REFUNDED ? 'refunded' : status === RefundRecordStatus.FAILED ? 'failed' : 'pending';
    await this.flightBookingModel
      .updateOne(
        { _id: bookingId },
        { $set: { [`changes.${index}.refundStatus`]: value, ...(reference && { [`changes.${index}.refundReference`]: reference }) } },
      )
      .exec();
  }

  /** PAY-01: paid after the hold expired (or paid twice): the whole payment goes back */
  async refundLatePayment(payment: PaymentDocument) {
    const refund = await this.issue(payment, payment.amount, 'hold_expired');
    payment.status = PaymentStatus.REFUNDED;
    await payment.save();
    return refund;
  }

  /** Safety net: refunds every cancelled booking still waiting for its refund */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async refundPendingCancellations(): Promise<number> {
    if (!this.stripeService.isConfigured) return 0;
    const common = { refundAmount: { $gt: 0 }, paymentReference: { $exists: true, $ne: null } };
    const flightFilter: QueryFilter<FlightBooking> = {
      ...common,
      status: BookingStatus.CANCELLED,
      refundStatus: RefundStatus.PENDING,
    };
    const hotelFilter: QueryFilter<HotelBooking> = {
      ...common,
      status: HotelBookingStatus.CANCELLED,
      refundStatus: HotelRefundStatus.PENDING,
    };
    const [flights, hotels] = await Promise.all([
      this.flightBookingModel.find(flightFilter, { _id: 1 }).limit(100).lean().exec(),
      this.hotelBookingModel.find(hotelFilter, { _id: 1 }).limit(100).lean().exec(),
    ]);
    let count = 0;
    for (const [type, list] of [
      [BookingType.FLIGHT, flights],
      [BookingType.HOTEL, hotels],
    ] as const) {
      for (const { _id } of list) {
        try {
          if (await this.refundBooking(type, _id)) count++;
        } catch (err) {
          this.logger.error(`Refund of ${type} booking ${_id.toString()} failed`, err as Error);
        }
      }
    }
    if (count) this.logger.log(`Issued ${count} refund(s)`);
    return count;
  }

  // =====================================================================================
  // Stripe refund webhooks: refund.updated, refund.failed, charge.refunded
  // =====================================================================================

  async handleEvent(event: Stripe.Event): Promise<boolean> {
    switch (event.type) {
      case 'refund.created':
      case 'refund.updated':
      case 'refund.failed':
        await this.syncFromStripe(event.data.object);
        return true;
      case 'charge.refunded':
        for (const r of event.data.object.refunds?.data ?? []) await this.syncFromStripe(r);
        return true;
      default:
        return false;
    }
  }

  // =====================================================================================
  // Viewing
  // =====================================================================================

  /** GET /api/refunds/:id (owner or admin) */
  async findOne(user: AuthUser, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid refund id');
    const refund = await this.refundModel.findById(id).exec();
    if (!refund) throw new NotFoundException('Refund not found');
    assertOwnerOrAdmin(user, refund.user);
    return this.toView(refund);
  }

  /** GET /api/refunds: my refunds, newest first */
  async findMine(user: AuthUser, query: PaginationQueryDto) {
    const filter = { user: new Types.ObjectId(user.id) };
    const [docs, total] = await Promise.all([
      this.refundModel.find(filter).sort({ createdAt: -1 }).skip(query.skip).limit(query.limit).exec(),
      this.refundModel.countDocuments(filter).exec(),
    ]);
    return paginate(
      docs.map((r) => this.toView(r)),
      total,
      query,
    );
  }

  // =====================================================================================
  // Helpers
  // =====================================================================================

  private async issue(payment: PaymentDocument, amount: number, reason: string, reference?: string) {
    // Claim the payment first: the unique index on "payment" makes double refunds impossible
    let refund: RefundDocument;
    try {
      refund = await this.refundModel.create({
        user: payment.user,
        bookingType: payment.bookingType,
        booking: payment.booking,
        payment: payment._id,
        amount,
        currency: PLATFORM_CURRENCY,
        status: RefundRecordStatus.PENDING,
        reason,
      });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        return this.refundModel.findOne({ payment: payment._id }).exec(); // already refunded
      }
      throw err;
    }

    try {
      const stripeRefund = await this.stripeService.stripe.refunds.create(
        {
          payment_intent: payment.stripePaymentId,
          amount: toCents(amount),
          metadata: {
            refundId: refund._id.toString(),
            bookingType: payment.bookingType,
            bookingId: payment.booking.toString(),
            reason,
          },
        },
        { idempotencyKey: `refund-${payment._id.toString()}` },
      );
      refund.stripeRefundId = stripeRefund.id;
      await refund.save();
      await this.notifications.notify(
        refund.user,
        NotificationType.REFUND_ISSUED,
        'Refund issued',
        `A refund of ${amount} ${PLATFORM_CURRENCY}${reference ? ` for booking ${reference}` : ''} was sent to your card.`,
        this.data(refund, reference),
      );
      await this.applyStatus(refund, this.statusOf(stripeRefund), reference);
    } catch (err) {
      this.logger.error(`Stripe refund for payment ${payment.stripePaymentId} failed`, err as Error);
      await this.applyStatus(refund, RefundRecordStatus.FAILED, reference);
    }
    return refund;
  }

  private async syncFromStripe(stripeRefund: Stripe.Refund) {
    let refund = await this.refundModel.findOne({ stripeRefundId: stripeRefund.id }).exec();
    // The webhook can arrive before refund.save() stored the id: fall back to our metadata
    const ownId = stripeRefund.metadata?.refundId;
    if (!refund && ownId && Types.ObjectId.isValid(ownId)) {
      refund = await this.refundModel.findById(ownId).exec();
      if (refund && !refund.stripeRefundId) {
        refund.stripeRefundId = stripeRefund.id;
        await refund.save();
      }
    }
    if (!refund && stripeRefund.metadata?.kind === 'fare-difference') {
      // FLT-27: a fare difference refund (kept on the booking's change, not as a Refund record)
      const { bookingId, changeIndex } = stripeRefund.metadata;
      if (bookingId && Types.ObjectId.isValid(bookingId) && changeIndex !== undefined) {
        await this.setFareRefundStatus(new Types.ObjectId(bookingId), Number(changeIndex), this.statusOf(stripeRefund), stripeRefund.id);
      }
      return;
    }
    if (!refund) return; // a refund made outside the platform (e.g. in the Stripe dashboard)
    await this.applyStatus(refund, this.statusOf(stripeRefund));
  }

  /** Moves the Refund (and the booking) to its new status once, and tells the user */
  private async applyStatus(refund: RefundDocument, status: RefundRecordStatus, reference?: string) {
    if (status === RefundRecordStatus.PENDING) return;
    const changed = await this.refundModel
      .findOneAndUpdate(
        { _id: refund._id, status: { $ne: status } },
        { $set: { status } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!changed) return;
    refund.status = status;

    const failed = status === RefundRecordStatus.FAILED;
    const bookingId = refund.booking.toString();
    if (refund.reason !== 'hold_expired') {
      if (refund.bookingType === BookingType.FLIGHT) {
        await this.flightBookings.markRefunded(bookingId, refund.stripeRefundId, failed);
      } else {
        await this.hotelBookings.markRefunded(bookingId, refund.stripeRefundId, failed);
      }
    }
    const ref = reference ?? (await this.loadBooking(refund.bookingType, refund.booking))?.reference;
    await this.notifications.notify(
      refund.user,
      failed ? NotificationType.REFUND_FAILED : NotificationType.REFUND_REFUNDED,
      failed ? 'Refund failed' : 'Refund completed',
      failed
        ? `We could not refund ${refund.amount} ${refund.currency}${ref ? ` for booking ${ref}` : ''}. Please contact support.`
        : `Your refund of ${refund.amount} ${refund.currency}${ref ? ` for booking ${ref}` : ''} is complete.`,
      this.data(refund, ref),
    );
  }

  private statusOf(r: Stripe.Refund): RefundRecordStatus {
    if (r.status === 'succeeded') return RefundRecordStatus.REFUNDED;
    if (r.status === 'failed' || r.status === 'canceled') return RefundRecordStatus.FAILED;
    return RefundRecordStatus.PENDING;
  }

  private async loadBooking(type: BookingType, id: string | Types.ObjectId): Promise<RefundableBooking | null> {
    const model = (type === BookingType.FLIGHT ? this.flightBookingModel : this.hotelBookingModel) as Model<
      FlightBooking | HotelBooking
    >;
    return model
      .findById(id, {
        user: 1,
        reference: 1,
        status: 1,
        cancelledBy: 1,
        refundAmount: 1,
        refundStatus: 1,
        paymentReference: 1,
      })
      .lean<RefundableBooking>()
      .exec();
  }

  private data(refund: RefundDocument, reference?: string) {
    return {
      bookingType: refund.bookingType,
      bookingId: refund.booking.toString(),
      refundId: refund._id.toString(),
      ...(reference && { reference }),
    };
  }

  private toView(r: RefundDocument) {
    return {
      id: r._id.toString(),
      bookingType: r.bookingType,
      bookingId: r.booking.toString(),
      paymentId: r.payment.toString(),
      stripeRefundId: r.stripeRefundId,
      amount: r.amount,
      currency: r.currency,
      status: r.status,
      reason: r.reason,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }
}

