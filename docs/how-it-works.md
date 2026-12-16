# How it works, in plain language

Covers what exists now (step 1). Updated as parts are added.

**The opening.** Five steps before the full run, each one idea: the laser, choosing where to go, rock blocking radio, trading maps, and nobody being in charge. It is the same simulation and the same drone code as the full run. The opening only decides when drones launch and when time pauses, so it can stop at a good moment. It always uses cave 21, picked because two drones lose contact and meet again quickly there. Every number is counted from the run. "How it works" reopens it.

**The cave.** Made from a seed number: chambers and tunnels are joined, then roughened with smooth random noise, then given stalactites. The same number always gives the same cave. Inside the computer it is a grid that says how far each point is from rock.

**Lidar.** Each drone fires about 72,000 laser beams a second from a spinning head. A beam travels until it hits rock and reports the distance, off by a couple of centimetres at random. Every dot on screen is one of those hits. The screen keeps roughly one dot per 17 cm of wall per drone, so it does not fill up.

**Each drone's own map.** Space is split into 1 metre boxes, each one unknown, free or rock. Beams that pass through a box mark it free. Three hits mark it rock.

**Where to go next ("frontier exploration").** A frontier is a free box next to an unknown one, so it is the edge of what the drone knows. The drone groups frontiers into openings, finds the cheapest safe route to each, and picks the nearest one that no teammate has said it is taking. When no openings are left, it flies home.

**Talking.** Radio works up to 60 m and through at most 2 m of rock. In contact, two drones compare notes and send only the map pieces the other lacks. A drone can also pass on what it heard from a third. Out of contact, they can waste time exploring the same place.

**Flying.** A drone cannot turn on the spot. It asks for a push, the motors answer slightly late, and momentum does the rest. It never closes on rock faster than it could brake, judged from its laser.

**No cheating.** The drones' code (`src/sim/brain`) cannot load the true cave (`src/sim/world`). Tests check this. The strongest one fills every part of the cave no drone has seen with solid rock and replays the flight: the paths are identical to the last digit.

**What is simplified.** Drones know their exact position, which real ones underground have to estimate. The "% mapped" figure is the referee's score, and no drone sees it. Wall shading on screen uses the true surface angle; drones are not given it. Battery, lost people, broken drones and tunnel collapses are not built yet.
