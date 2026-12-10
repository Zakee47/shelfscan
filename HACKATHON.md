# Shelfscan | Supabase Builder Day London

**Pitch:** A drone gives a supermarket a pair of eyes. Shelfscan uses those observations to show what changed and test whether a robot could restock a specific bay.

| Demo beat | What to show |
| --- | --- |
| Observe | Start the event-hall replay from the phone controller. The digital twin follows the simulated drone and shows a frame per table. |
| Compare | Switch between last night's and tonight's scans. T-02 has a new granola gap, and T-03 has a misplaced tea box. |
| Act | Run the humanoid and the restock cart at T-02. The simulated approach is 0.85 m wide: the humanoid fits, but the cart needs 0.95 m. |
| Explain | Open a verdict's evidence frame and MuJoCo checkpoint to compare the tabletop observation with the simulated result. |

## Small event hall: props and optional capture

Set out three roughly 1.8 m folding tables, marked **T-01 Coffee**, **T-02 Granola**, and **T-03 Tea**. Use four light boxes per table. To stage tonight's scan, remove a granola box and move a tea box out of line. The 7.2 × 5.4 m twin and its 0.85 m modelled approach are illustrative, not hall measurements; keep real walkways and exits clear. Open `/?site=hall` on the big screen and `/controller?site=hall` on the phone. The original 12-bay supermarket is at `/?site=store`.

Plan to use the seeded replay while the hall is occupied. If the venue permits an optional Neo 2 capture, use only a cordoned, empty area before doors open: Zak pilots manually in DJI Fly and keeps any low hover route on the clear side of the table line, away from people and obstacles, never over anyone. If the space cannot be kept clear, use a handheld camera or the seeded frames instead. Shelfscan does not fly the drone; the laptop capture tool is read-only.

**Supabase role:** anonymous demo login, relational scans and run history, Realtime phone-to-screen commands, and Storage for opt-in PNG evidence.

**What is real today:** the interactive twin, replay, nightly diff, MuJoCo trials, and real DJI Neo 2 footage: an autonomous Circle QuickShot flight driven over USB through DJI Fly (or a hand-flown or uploaded clip) is sampled into frames placed around the twin and labelled REAL. The supplied geometry, stock observations, and drone trajectory are synthetic. Real footage is attached as visual evidence; it does not generate a model or change stock states. Live reconstruction and real robot execution remain future work.
