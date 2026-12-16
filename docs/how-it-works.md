# How it works, in plain language

Covers what exists now (steps 1 and 2). Updated as parts are added.

**The opening.** Six steps before the full run, each one idea: the laser, choosing where to go, rock blocking radio, trading maps, telling a person from a warm rock, and nobody being in charge. It is the same simulation and the same drone code as the full run. The opening only decides when drones launch and when time pauses, so it can stop at a good moment. It always uses cave 44, picked because two drones lose contact, meet again and find someone quickly there. Every number is counted from the run. "How it works" reopens it.

**The cave.** Made from a seed number: chambers and tunnels are joined, then roughened with smooth random noise, then given stalactites. The same number always gives the same cave. Inside the computer it is a grid that says how far each point is from rock.

**Lidar.** Each drone fires about 72,000 laser beams a second from a spinning head. A beam travels until it hits rock and reports the distance, off by a couple of centimetres at random. Every dot on screen is one of those hits. The screen keeps roughly one dot per 17 cm of wall per drone, so it does not fill up.

**Each drone's own map.** Space is split into 1 metre boxes, each one unknown, free or rock. Beams that pass through a box mark it free. Three hits mark it rock.

**Where to go next ("frontier exploration").** A frontier is a free box next to an unknown one, so it is the edge of what the drone knows. The drone groups frontiers into openings, finds the cheapest safe route to each, and picks the nearest one that no teammate has said it is taking. When no openings are left, it flies home.

**Talking.** Radio works up to 60 m and through at most 2 m of rock. In contact, two drones compare notes and send only the map pieces the other lacks. A drone can also pass on what it heard from a third. Out of contact, they can waste time exploring the same place.

**Flying.** A drone cannot turn on the spot. It asks for a push, the motors answer slightly late, and momentum does the rest. It never closes on rock faster than it could brake, judged from its laser.

**Battery.** Hovering drains it, and flying fast or turning hard drains it faster. A full one lasts roughly four minutes, which is short on purpose so it matters in a cave this size. Before going anywhere, a drone works out the cost of getting there and then home again, and only goes if it can afford both. At the base a battery swap takes ten seconds. If a battery does run out, the drone drops where it is.

**Finding people.** Five people are placed at random, sitting or lying down, some colder than others. Ten patches of rock are warm too. Each drone has a small, noisy heat camera (64 by 48 pixels, four pictures a second). It looks for warm blobs and scores each one on size, warmth, shape, how sharp its edge is and whether it sits on the ground. A drone flies closer to check anything unclear. Pictures from one place are averaged, so staring does not make it surer, but a look from a new side does. Above 80% it reports a person. It can miss people and it can be fooled.

**Where the scoring came from.** The weights are fitted by a simple method (logistic regression) to about 12,900 warm blobs recorded while flying 18 practice caves. Those caves are not used for anything else. The percentages are the drone's own score. They have not been checked against how often it is really right.

**The base.** A radio at the cave mouth with a memory but no eyes. A person counts as reported only once the news has got back there, carried by a drone or passed along by radio.

**Breaking a drone.** It drops and goes silent. Nobody tells the others. Whatever it had mapped but not yet shared is lost. The others stop reserving the place it was heading for once they have not heard from it for a while.

**Collapsing a tunnel.** Rubble fills the real cave. The drones' maps still show an open tunnel until a laser hits the rubble. A drone that sees rock exactly where a teammate once flew knows something has changed, marks it blocked, and spreads the news by radio. Then routes are planned again. If no known way home is left, it looks for a new one.

**No cheating.** The drones' code (`src/sim/brain`) cannot load the true cave (`src/sim/world`). Tests check this. The strongest one fills every part of the cave no drone has seen with solid rock and replays the flight: the paths are identical to the last digit. Another collapses a tunnel nobody is looking at and checks that no drone changes course until a laser hits the rubble. A third covers the heat cameras and checks that nobody is found.

**How well it does so far.** Measured once on caves 201 to 224, which were not used for tuning or fixing anything. All 24 were fully mapped. The team reported 106 of 120 people and mistook 2 warm rocks for people. Two of 144 drones were lost, both out of battery in cave 216, which has a tight gap they kept bumping into. Runs took 2 to 5.5 minutes of cave time. Run it yourself: `sh tools/dev/many.sh 201 224`. A fuller comparison of methods comes in step 3.

**Tight gaps.** The map is made of 1 metre boxes, so a narrow gap can look like solid rock. If a drone can see cave beyond but knows no way there, it tries gaps that its laser beams pass through.

**What is simplified.** Drones know their exact position, which real ones underground have to estimate. The "% mapped" figure is the referee's score, and no drone sees it. Wall shading on screen uses the true surface angle; drones are not given it. People do not move or call out. A drone is destroyed only by you, by rubble or by an empty battery, not by bumping into a wall.
