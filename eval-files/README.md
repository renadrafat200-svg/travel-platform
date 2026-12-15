# Evaluation test files (Seed List row IMG)

| File | Use |
| --- | --- |
| `valid.jpg`, `valid.png` | Valid uploads (hotel photo, post image, activity image) |
| `image-1.jpg` … `image-6.jpg` | Six valid images (more than the per-item limit, to test it) |
| `airline-logo.png` | Logo for the airline created live (AL3) |
| `hotel-photo.jpg` | Photo for the hotel created live (H3) |
| `doc.pdf` | Not an image: the upload must be rejected |
| `big.jpg` (> 5 MB) | Written by `npm run eval:seed` to `backend/eval-output/big.jpg`: must be rejected as too large |
