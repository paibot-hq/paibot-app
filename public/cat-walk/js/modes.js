// Ways to play, on top of plain walking. Empty for now: the cat just walks.
//
// To add one, put its code in js/modes/<id>/ and list it here; a button for it then appears on the first screen,
// and nothing of it is downloaded until that button is pressed:
//
//   export const MODES = [{ id: 'escape', label: '家から脱走する', load: () => import('./modes/escape/chase.js') }];
//
// The module's default export is a class made with G, the running game (G.cat, G.world, G.town, G.life, G.snd, G.cam,
// G.hour, G.say(text, seconds) ...):
//   ready()   async, once: load models, sounds, add its own HTML
//   enter()   the button was pressed (every time)
//   step(dt)  every frame while it is on, after the cat has moved
//   noise(r)  the cat meowed or made a sound that carries r metres (optional)
//   leave()   hide everything it added; call G.leave() to end the mode from inside
//   ownsClock true if it moves G.hour itself
export const MODES = [];
