# The plan, written before any test cave was flown

**Methods.** Everything is shared except how a drone picks its next job: solo, nearest, info, auction, messenger (see `src/sim/brain/choose.js`).

**Tuning.** Settings were chosen on practice caves 301 to 312 only. The heat detector was fitted on 9001 to 9018. They are frozen from this commit.

**One false start, for the record.** The test was started once and stopped after about ten minutes, because watching the opening made me doubt one setting (how hard the auction pushes drones apart). No test result was looked at, and the partial file was deleted. Seven more variations were then tried on the practice caves. None beat the original settings, so nothing changed and the test was started again from zero.

**Test caves.** 501 to 540, never flown before. Every method flies the same 40 caves, once each, with the same seed for the cave, the people and the sensor noise.

**What decides it.** The time until the base knows 90% of the cave, averaged over the 40 caves. Lowest wins and becomes the default in the demo, unless it reports clearly fewer people than "nearest" (95% range of the difference entirely below zero).

**Also reported, whatever they show.** Time until the team has mapped 90%, time until everyone is home, people reported, false alarms, drones lost, space mapped twice.

**Error bars.** 95% ranges from resampling the 40 caves 10,000 times. Differences are taken cave by cave against "nearest". A mission that does not get there in 600 seconds counts as 600.

**Reference cases**, on caves 501 to 520 only, not in the contest: radio that always works, one drone, three drones.

With this many measures, one or two could look different by luck. Only the deciding one is treated as the result.
