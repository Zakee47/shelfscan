# Shelfscan | Supabase Builder Day London

**Pitch:** A drone gives a supermarket a pair of eyes. Shelfscan uses those observations to show what changed and test whether a robot could restock a specific bay.

| Demo beat | What to show |
| --- | --- |
| Observe | Run the aisle patrol from the phone controller. The digital twin follows the drone and surfaces a frame per shelf. |
| Compare | Switch between last night's and tonight's scans. Highlight the four changed bays; A3-2 changed from stocked to a gap. |
| Act | Run the humanoid and the restock cart at A3-2. Same evidence, different result: the cart cannot reach 1.72 m; the humanoid can. |
| Explain | Open the evidence frame on a verdict. Show how a specific shelf observation supports the task check. |

**Supabase role:** anonymous demo login, relational scans and run history, Realtime phone-to-screen commands, and Storage for opt-in PNG evidence.

**What is real today:** the interactive twin, replay, nightly diff, deterministic scoring, and real DJI Neo 2 footage: an autonomous Circle QuickShot flight driven over USB through DJI Fly (or a hand-flown or uploaded clip) is sampled into frames placed around the twin and labelled REAL. The supplied geometry, stock observations, and drone trajectory are synthetic. Real footage is attached as visual evidence; it does not generate a model or change stock states. Live reconstruction and real robot execution remain future work.
