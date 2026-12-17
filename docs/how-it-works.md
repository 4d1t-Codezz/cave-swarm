# How it works, in plain language

Covers what exists now (steps 1 to 4). Updated as parts are added.

**The opening.** Seven steps before the full run, each one idea: the laser, choosing where to go, rock blocking radio, trading maps, telling a person from a warm rock, nobody being in charge, and learning by practice. It is the same simulation and the same drone code as the full run. The opening only decides when drones launch and when time pauses, so it can stop at a good moment. It always uses cave 77, picked because two drones lose contact, meet again and find someone quickly there. Every number is counted from the run. "How it works" reopens it.

**The cave.** Made from a seed number: chambers and tunnels are joined, then roughened with smooth random noise, then given stalactites. The same number always gives the same cave. Inside the computer it is a grid that says how far each point is from rock.

**Lidar.** Each drone fires about 72,000 laser beams a second from a spinning head. A beam travels until it hits rock and reports the distance, off by a couple of centimetres at random. Every dot on screen is one of those hits. The screen keeps roughly one dot per 17 cm of wall per drone, so it does not fill up.

**Each drone's own map.** Space is split into 1 metre boxes, each one unknown, free or rock. Beams that pass through a box mark it free. Three hits mark it rock.

**Where to go next ("frontier exploration").** A frontier is a free box next to an unknown one, so it is the edge of what the drone knows. The drone groups frontiers into openings and finds the cheapest safe route to each. Once a second it picks one. How it picks is the interesting part, and there are six versions to compare:

1. *Every drone for itself.* The nearest opening, ignoring where teammates are going.
2. *Nearest free opening.* The nearest one no teammate has claimed by radio.
3. *Biggest promise ("information gain").* From each opening it looks out in 120 directions through its own map and adds up the blank space before any known rock. That is a guess at how much new cave it would see. A big guess is worth a longer trip.
4. *Auction.* Drones in radio contact send each other their ten best scores. Each one then works through the same list: best bid first, that drone gets that opening, openings close by lose value, next. They all do the same sum, so they agree without a boss. Out of contact, two can still pick the same place.
5. *Auction with a messenger.* A map is no use if it never gets out. So "take the news back to the base" is one more job in the auction. It is worth more the more unreported map a drone is carrying, and a lot more if it knows of a person. Drones pass on what the base has already been told, so two do not carry the same news if they have been in touch.
6. *Trained by practice.* The same list of jobs, but a small neural network has the last word. See the next part.

Ride along with a drone to see its short list: the openings it is weighing up, how far each one is, and which ones a teammate has taken.

**How the trained one learned.** Nobody told it what a good decision is. It flew practice missions, and decisions that led to the base learning the cave sooner, or to people being reported, became a little more likely. This is called reinforcement learning.

- *What it decides.* Once every few seconds, a drone makes a short list of at most 12 jobs: up to ten openings, the nearest warm spot worth checking, and taking the news back. The network gives each job a score and the drone takes the best. It does not steer the drone. Flying, mapping, radio and battery checks are the same code as for every other method.
- *What it knows.* For each job: how far it is, how much new cave it might show, how far it is from home, and what the auction would pick. Plus the drone's own battery and unreported news, and what it last heard from each teammate. All of that comes from the drone's own map and radio.
- *It starts from the auction.* Before any practice it copies the auction's choice. Practice teaches it when to disagree. While riding along, an orange ring shows what the auction said whenever the network chose something else.
- *Where it practised.* The full simulation is too slow to learn in, so there is a fast copy of it on the graphics card. It flies 320 caves at once, with each cave reduced to about 950 linked spots. The network used here flew about 261 days' worth of missions in 35 minutes.
- *Its size.* About 22,000 numbers, small enough to run in the browser for all six drones.

*Longer was not better.* After 60 minutes it was better in the fast copy but worse in the full simulation, so it had begun to learn quirks of the simplified world. The version used was picked on practice caves, before the test caves were flown. Letting drones wait in place as a radio link was also tried. It did not help and was removed.

**Talking.** Radio works up to 60 m and through at most 2 m of rock. In contact, two drones compare notes and send only the map pieces the other lacks. A drone can also pass on what it heard from a third. Out of contact, they can waste time exploring the same place.

**Flying.** A drone cannot turn on the spot. It asks for a push, the motors answer slightly late, and momentum does the rest. It never closes on rock faster than it could brake, judged from its laser.

**Battery.** Hovering drains it, and flying fast or turning hard drains it faster. A full one lasts roughly four minutes, which is short on purpose so it matters in a cave this size. Before going anywhere, a drone works out the cost of getting there and then home again, and only goes if it can afford both. At the base a battery swap takes ten seconds. If a battery does run out, the drone drops where it is.

**Finding people.** Five people are placed at random, sitting or lying down, some colder than others. Ten patches of rock are warm too. Each drone has a small, noisy heat camera (64 by 48 pixels, four pictures a second). It looks for warm blobs and scores each one on size, warmth, shape, how sharp its edge is and whether it sits on the ground. A drone flies closer to check anything unclear. Pictures from one place are averaged, so staring does not make it surer, but a look from a new side does. Above 80% it reports a person. It can miss people and it can be fooled.

**Where the scoring came from.** The weights are fitted by a simple method (logistic regression) to about 12,900 warm blobs recorded while flying 18 practice caves. Those caves are not used for anything else. The percentages are the drone's own score. They have not been checked against how often it is really right.

**The base.** A radio at the cave mouth with a memory but no eyes. A person counts as reported only once the news has got back there, carried by a drone or passed along by radio.

**Breaking a drone.** It drops and goes silent. Nobody tells the others. Whatever it had mapped but not yet shared is lost. The others stop reserving the place it was heading for once they have not heard from it for a while.

**Collapsing a tunnel.** Rubble fills the real cave. The drones' maps still show an open tunnel until a laser hits the rubble. A drone that sees rock exactly where a teammate once flew knows something has changed, marks it blocked, and spreads the news by radio. Then routes are planned again. If no known way home is left, it looks for a new one.

**No cheating.** The drones' code (`src/sim/brain`) cannot load the true cave (`src/sim/world`). Tests check this. The strongest one fills every part of the cave no drone has seen with solid rock and replays the flight: the paths are identical to the last digit. Another collapses a tunnel nobody is looking at and checks that no drone changes course until a laser hits the rubble. A third covers the heat cameras and checks that nobody is found.

**Which way of deciding works best.** Every method flew the same 40 caves (601 to 640) once, with the same seeds. No method had flown any of them before, and the trained network was frozen first. The rule for picking a winner was written down in `bench/PLAN.md` before the test: the soonest the base knows 90% of the cave, unless that method clearly reports fewer people. Brackets are 95% ranges.

| Method | Base knows 90% (s) | Drones mapped 90% (s) | Everyone home (s) | People reported | False alarms | Drones lost | Space mapped twice |
|---|---|---|---|---|---|---|---|
| Every drone for itself | 143 (135 to 154) | 81 (73 to 92) | 282 (251 to 314) | 178 of 200 | 6 | 0 of 240 | 30% |
| Nearest free opening | 133 (124 to 145) | 72 (64 to 83) | 251 (215 to 290) | 179 of 200 | 6 | 1 of 240 | 32% |
| Biggest promise | 137 (125 to 151) | 68 (57 to 83) | 270 (234 to 308) | 173 of 200 | 6 | 0 of 240 | 38% |
| Auction | 126 (120 to 131) | 59 (54 to 65) | 248 (222 to 278) | 174 of 200 | 8 | 0 of 240 | 42% |
| Auction with a messenger | 113 (105 to 125) | 67 (61 to 76) | 289 (253 to 330) | 175 of 200 | 11 | 0 of 240 | 43% |
| **Trained by practice** | **103 (97 to 110)** | **59 (54 to 65)** | 278 (251 to 309) | 172 of 200 | 6 | 0 of 240 | 39% |

*What it shows.* The trained drones win, so they are what the demo uses. Cave by cave, the base knew 90% sooner than with "nearest free opening" by 30 seconds (21 to 40), and sooner than with the best hand-written method, the auction with a messenger, by 10 seconds (2 to 20). The messenger idea made the mapping itself slower, because drones keep flying home. The trained drones mapped as fast as the plain auction and still got the news out sooner.

*How solid it is.* The lead over the best hand-written method is real but small. The trained drones were sooner in 26 of the 40 caves and later in the rest. One cave (611) gave them a lead of 143 seconds. Without it the average lead is 7 seconds (1 to 13). Most of the total gain over "nearest free opening" comes from the hand-written messenger idea, and practice adds the last part.

*What it does not show.* The trained drones did not find more people. They reported the fewest of the six, 172 of 200, though the differences are small enough to be luck. They did not clearly get everyone home sooner or later than the others either. They were never rewarded for finishing early, and it shows: sometimes the cave is fully mapped and one drone still spends minutes rechecking warm spots.

*What goes wrong.* About one person in eight is missed, whichever method is used. In one of the 40 trained missions somebody was still flying when the clock stopped at ten minutes.

*Three reference points*, on the first 20 of those caves. If rock did not block radio, the base would know 90% after 53 seconds (49 to 58), so there is still a lot of room above any of these methods. With the hand-written messenger method, one drone alone needs 334 seconds (302 to 368), and three need 156 (131 to 186).

*The first test.* The five hand-written methods flew caves 501 to 540 earlier, before the drones learned to back out when wedged against rock. The messenger won that one too, at 112 seconds. Those caves were later used to choose the network, so they no longer count as a fair test.

*Limits.* These are computer-made caves of one general kind, with drones that know exactly where they are. The network practised on the same kind of cave it was tested on, so this says nothing yet about how it would do in a very different one. The numbers compare the methods with each other. They do not predict how real drones would do.

*Check it yourself.* `node bench/report.mjs test2` rebuilds the table from the raw missions in `bench/results/test2.jsonl`. `node bench/run.mjs test2 601 640 messenger,trained` flies any that are missing from that file.

**Tight gaps.** The map is made of 1 metre boxes, so a narrow gap can look like solid rock. If a drone can see cave beyond but knows no way there, it tries gaps that its laser beams pass through.

**What is simplified.** Drones know their exact position, which real ones underground have to estimate. The "% mapped" figure is the referee's score, and no drone sees it. Wall shading on screen uses the true surface angle; drones are not given it. People do not move or call out. A drone is destroyed only by you, by rubble or by an empty battery, not by bumping into a wall.
