// The list of rooms, in play order.
//
// To add a room, create js/rooms/<name>/logic.js and view.js and add an entry here.
// slug is the room's address (/dsa-the-fun-way/<slug>): letters and dashes only, and
// never change one that is live, or shared links break.
//
// logic.js (pure, no DOM) exports:
//   meta            { fn: ['two', 'sum'], shape: 'pair', inputs: { numbers, target } }
//                   shape: see SHAPES in codegen.js. A mode may carry its own meta.
//   question        what an interviewer would ask; shown above the code as a comment
//   modes           [{ id, title, blurb, time, space, lines, braces, room }]
//                   the approaches the player can pick, with their complexity
//   initial(mode)   starting state (plain JSON) for that approach
//   apply(state, action) -> { state, fx } if accepted, { reject: 'why' } if not
//   due(state)      -> the step that has to come next, or null when the player decides.
//                      One tap is one step of the program: it changes one thing in the room.
//                      A due step is taken with the action { t: 'tick' }.
//   state.ran       the keys of the lines the last action ran; they light up
//   code(state)     -> the program so far as language-neutral nodes
//                      (see js/engine/codegen.js, which writes it in any language)
//   explain(state)  -> { line key: 'what this line does' }  shown when a line of the
//                      enlarged code is tapped. Write for someone new to DSA.
//   words(mode)     optional: { variable: 'what it holds' }, on top of those in explain.js
//   notes(state)    -> { line key: 'i = 1' }  live values written behind the loops
//   values(state)   -> { variable: what it holds now }  null = no value yet. Arrays and a
//                      Map are written out.
//   hint(state)     -> one line of guidance
//   state.warn      optional: truthy when the last move went the wrong way; lights up Undo
//   counter(state)  -> { label, value }
//   solved(state)   -> boolean
//   summary(state)  -> { title, lines }
//   next(state)     -> the right next action in the smart approach; gives the finished
//                      code for the "write it from memory" test (engine/writer.js)
//   tests           { cases, random, big }  rows that typed code is tested on (engine/run.js)
//
// view.js exports async mount(host, api, mode) -> { render(state, fx), destroy() }
// The view builds the room from js/engine3d and is loaded when a room is opened.
//   api.act(action) -> true if accepted;  api.say(text) shows a message
//
// The engine keeps the list of accepted actions. Undo, save and resume all
// work by replaying that list through apply(), so rooms get them for free.
// Shared objects (block, penguin, crate, door) live in js/engine3d/actors.js.
// Brute force (testing pairs by hand) is in js/rooms/shared and can be reused
// by any room with a row of blocks.

import * as sortedLogic from './sorted/logic.js';
import * as jumbledLogic from './jumbled/logic.js';
import * as cubesLogic from './cubes/logic.js';
import * as platesLogic from './plates/logic.js';

export const rooms = [
  { id: 'sorted', slug: 'two-sum-sorted-array', title: 'The sorted corridor', teaches: 'Two pointers', ...sortedLogic, view: () => import('./sorted/view.js') },
  { id: 'jumbled', slug: 'two-sum-unsorted-array', title: 'The jumbled corridor', teaches: 'Hash map', ...jumbledLogic, view: () => import('./jumbled/view.js') },
  { id: 'cubes', slug: 'sort-an-array', title: 'The cube shelf', teaches: 'Sorting by swapping', ...cubesLogic, view: () => import('./cubes/view.js') },
  { id: 'plates', slug: 'next-bigger-number', title: 'The plate stack', teaches: 'Stacks', ...platesLogic, view: () => import('./plates/view.js') },
];

// Shown greyed out below the rooms: { title, teaches }
export const upcoming = [];
