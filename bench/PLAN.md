# Test plans, each written before any of its caves were flown

There have been two tests. The second one, with the trained network, is the one the app shows.

# Test 1: five hand-written methods, caves 501 to 540

**Methods.** Everything is shared except how a drone picks its next job: solo, nearest, info, auction, messenger (see `src/sim/brain/choose.js`).

**Tuning.** Settings were chosen on practice caves 301 to 312 only. The heat detector was fitted on 9001 to 9018. They are frozen from this commit.

**One false start, for the record.** The test was started once and stopped after about ten minutes, because watching the opening made me doubt one setting (how hard the auction pushes drones apart). No test result was looked at, and the partial file was deleted. Seven more variations were then tried on the practice caves. None beat the original settings, so nothing changed and the test was started again from zero.

**Test caves.** 501 to 540, never flown before. Every method flies the same 40 caves, once each, with the same seed for the cave, the people and the sensor noise.

**What decides it.** The time until the base knows 90% of the cave, averaged over the 40 caves. Lowest wins and becomes the default in the demo, unless it reports clearly fewer people than "nearest" (95% range of the difference entirely below zero).

**Also reported, whatever they show.** Time until the team has mapped 90%, time until everyone is home, people reported, false alarms, drones lost, space mapped twice.

**Error bars.** 95% ranges from resampling the 40 caves 10,000 times. Differences are taken cave by cave against "nearest". A mission that does not get there in 600 seconds counts as 600.

**Reference cases**, on caves 501 to 520 only, not in the contest: radio that always works, one drone, three drones.

With this many measures, one or two could look different by luck. Only the deciding one is treated as the result.

# Test 2: the same five and a trained network, caves 601 to 640

**Why everything is flown again.** The flying code changed after test 1: drones now back out when they get wedged against rock. That helps every method, so old times cannot be compared with new ones. Caves 501 to 540 also became practice caves.

**The new method.** Trained: a small neural network (about 22,000 numbers) that sees the auction's choice as advice and then scores the list itself. It gets the same list of jobs as "messenger", the same maps, radio and batteries, and nothing else. It practised only in a fast copy of the world (`train/world.py`), on caves 10001 to 10440, and was checked there on 10441 to 10480.

**How the network was picked.** Training runs were compared in the full simulation on practice caves 501 to 540. One idea was tried and dropped: letting drones wait in place as a radio link did not help. Training longer was also worse: after 60 minutes the network scored better in the fast practice world (99 s against 104 s) but worse in the full simulation (116 s against 100 s, with "messenger" at 113 s), so it had started to learn quirks of the simplified world. The one used was saved after 35 minutes (step 1,100). Three networks were tried this way on the same 40 practice caves and the best was kept, so its practice score is probably a little flattering. The network and all settings are frozen from the commit that contains this plan.

**Test caves.** 601 to 640, never flown before by any method. Every method flies all 40 once, with the same seeds.

**What decides it.** The same rule as before. The lowest average time until the base knows 90% of the cave wins and becomes the default, unless it reports clearly fewer people than "nearest". 600 seconds if it never gets there. If the trained network loses, it stays in the table and the better method stays the default.

**Also reported, whatever they show:** the same measures as in test 1, and the trained network against "messenger", cave by cave. Error bars as in test 1. Three references fly the first 20 caves: one drone and three drones with "messenger", and perfect radio with the plain auction, since there is then no news to carry. Raw missions go to `bench/results/test2.jsonl`.
