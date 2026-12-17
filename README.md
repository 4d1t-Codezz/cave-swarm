# Cave Swarm

**[Play it in your browser](https://4d1t-codezz.github.io/cave-swarm/)** (best on a computer with a decent graphics card)

Six drones fly into a pitch-black cave none of them has seen. They map it with lasers, look for five missing people with heat cameras, and bring the news back out. Nobody steers them and none of them is in charge. It all runs live in your browser.

![Six drones mapping a cave in the dark, each dot one laser hit, at four times normal speed](docs/swarm.webp)

Every dot is one simulated laser hit. The cave looks empty until a drone has seen it, because until then nobody knows what is there.

## Run it yourself

You need [Node.js](https://nodejs.org).

```
npm install
npm run build
node open.mjs
```

Then open http://localhost:5188. On Windows it opens by itself, and after the first two commands you can also just double-click `Cave Swarm.bat`.

## It shows you how it works first

Seven short steps come before the full run: the laser, choosing where to go, rock blocking the radio, trading maps, telling a person from a warm rock, nobody being in charge, and learning by practice. Each one is the real simulation, paused at a good moment.

## What you can do

| Button | What it does |
|---|---|
| Click a drone | Ride with it. You see only what that drone knows. |
| Break a drone | It drops and goes silent. The others are not told. |
| Collapse a tunnel | The drones find out only when a laser hits the rubble. |
| Who mapped what | Colours the cave by the drone that mapped it. |
| How they decide | Compares six ways of choosing where to go, and lets you watch each one. |
| New cave | A fresh random cave. |

![Riding with drone 2 as its heat camera picks up something that is 67% likely to be a person](docs/ride.jpg)

## What each drone does by itself

- **Maps.** It fires about 72,000 laser beams a second and builds its own 3D map of free space, rock and unknown.
- **Chooses.** It lists the edges of what it knows and picks where to go next.
- **Talks.** Radio reaches 60 m, and at most 2 m of rock. In contact, drones swap the parts of the map the other lacks. Out of contact, they are on their own.
- **Searches.** A small, noisy heat camera looks for warm shapes. Some rocks are warm too, so it flies closer to check.
- **Gets home.** It only goes somewhere if the battery covers the trip there and back.

**They cannot cheat.** The drones' code has no access to the real cave. One test fills every part of the cave that no drone has seen with solid rock and flies the mission again: the paths are identical to the last digit.

## Does learning help?

A person found deep in a cave is no use until somebody outside knows. So the score is how soon the base at the entrance knows 90% of the cave. All six methods flew the same 40 caves, which none of them had flown before. The rule for picking the winner was [written down first](bench/PLAN.md).

| How the drones decide | Base knows 90% of the cave | People reported, of 200 |
|---|---:|---:|
| Every drone for itself | 143 s | 178 |
| Nearest opening no teammate has claimed | 133 s | 179 |
| Opening that promises the most new cave | 137 s | 173 |
| Drones bid for openings in an auction | 126 s | 174 |
| Auction, with carrying the news home as a job | 113 s | 175 |
| **Small neural network, trained by practice** | **103 s** | 172 |

- The trained drones got the news out first. Their lead over the best hand-written method is real but small: 10 seconds on average (95% range 2 to 20), and they were sooner in 26 of the 40 caves.
- They did **not** find more people. They reported the fewest, though the differences are small enough to be luck. Every method misses about one person in eight.
- Most of the gain over the simpler methods comes from a hand-written idea: treating "take the news home" as a job.

The network has about 22,000 numbers. It practised for 35 minutes in a simplified copy of the simulation on a graphics card, which was about 261 days' worth of missions.

![All 40 missions for each of the six methods](docs/compare.jpg)

## And somewhere it never practised?

The swarm also flew a rebuilt version of the real underground course from DARPA's 2021 Subterranean Challenge finals, made from DARPA's own laser survey. Each method flew it four times.

**The trained drones did not win there.** "Every drone for itself" had half the course mapped first in all four rounds. Every flight found one or two of the three warm mannequins, and all 24 missed the same third one. The drones count a place as done once the laser has mapped it, even if the heat camera barely looked.

This was a demonstration, not a fair test. The flying in tight spaces was fixed by watching flights on that same course, and the results cannot be compared with those of the real teams. **The course is not included here**, because the survey does not say whether it may be shared. [The details are here](docs/how-it-works.md).

## What it is not

- The drones always know exactly where they are. Real ones underground have to work that out, which is one of the hardest parts.
- There is no smoke, dust or water, and people do not move or call out.
- Bumping into a wall does not break a drone.
- The caves are computer-made, and the network practised on the same kind it was tested on.

The numbers compare these six methods with each other. They do not predict how real drones would do.

## Look inside

| Where | What |
|---|---|
| [docs/how-it-works.md](docs/how-it-works.md) | Every part in plain language, full results and limits |
| [src/sim/brain](src/sim/brain) | The drones' code: mapping, route planning, deciding, heat detection |
| [src/sim/world](src/sim/world) | The real cave, sensors and radio, which the drones' code cannot load |
| [bench](bench) | The test plans, and the raw result of every mission |
| [train](train) | The practice world and training code (Python and PyTorch, needs an Nvidia card) |

`npm test` runs 23 tests and takes several minutes. Three need the DARPA course and are skipped without it. `node bench/report.mjs test2` rebuilds the results table from the raw missions.

Built with [three.js](https://threejs.org), [Vite](https://vite.dev) and the [Archivo](https://github.com/Omnibus-Type/Archivo) typeface.
