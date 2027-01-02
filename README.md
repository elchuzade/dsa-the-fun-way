# DSA the fun way

A 3D puzzle game for the browser, on phones and computers, that teaches data structures and algorithms.
You move penguins and ice blocks around a room, and the matching code writes itself
on the projector next to it, in any of 10 languages. Once you have solved a room the smart
way, you can try to write its code from memory. Python, JavaScript and TypeScript are run on
tests with edge cases; the other languages are compared with the game's solution.

**Play it: https://elchuzade.com/dsa-the-fun-way**

- [Room 1, the sorted corridor](https://elchuzade.com/dsa-the-fun-way/two-sum-sorted-array): brute force and two pointers
- [Room 2, the jumbled corridor](https://elchuzade.com/dsa-the-fun-way/two-sum-unsorted-array): brute force and a hash map
- [Room 3, the cube shelf](https://elchuzade.com/dsa-the-fun-way/sort-an-array): bubble sort and quicksort
- [Room 4, the plate stack](https://elchuzade.com/dsa-the-fun-way/next-bigger-number): brute force and a stack (next bigger number)
- [Room 5, the fish market](https://elchuzade.com/dsa-the-fun-way/best-time-to-buy-and-sell): brute force and one pass (buy and sell)
- [Room 6, the frozen library](https://elchuzade.com/dsa-the-fun-way/binary-search): brute force and binary search
- [Room 7, the penguin chain](https://elchuzade.com/dsa-the-fun-way/reverse-linked-list): brute force and turning the arrows (reverse a linked list)
- [Room 8, the sliding sledge](https://elchuzade.com/dsa-the-fun-way/longest-stretch-without-repeats): brute force and a sliding window
- [Room 9, the overlapping floes](https://elchuzade.com/dsa-the-fun-way/merge-intervals): brute force and sort and sweep (merge intervals)
- [Room 10, the podium](https://elchuzade.com/dsa-the-fun-way/kth-largest-number): brute force and quickselect (k-th largest)
- [Room 11, the fishing holes](https://elchuzade.com/dsa-the-fun-way/house-robber): brute force and dynamic programming (house robber)
- [Room 12, the nesting tree](https://elchuzade.com/dsa-the-fun-way/kth-smallest-in-search-tree): brute force and an in-order walk (search tree)
- [Room 13, the floating islands](https://elchuzade.com/dsa-the-fun-way/connected-groups): brute force and depth-first search (graph)
- [Room 14, the vending machine](https://elchuzade.com/dsa-the-fun-way/coin-change): brute force and a table (coin change)

## Run it locally

There is no build step. Serve the folder and open http://localhost:4173

```bash
python3 -m http.server 4173
```

## Where things are

- `js/rooms/` the rooms. `index.js` explains how to add one.
- `js/engine/` code generation, projector, saving, sound, anonymous usage counts
- `js/engine3d/` the 3D scene and its objects, built on Three.js (`js/vendor/three`, MIT)
- `js/vendor/micropython` runs typed Python in the browser (MIT)
- `art/` the penguin's Blender file and the script that models it
- `sw.js` offline support. Raise `VERSION` whenever a file changes.
- `deploy.sh` puts it online, `LINKING.md` explains how the portfolio shows it
