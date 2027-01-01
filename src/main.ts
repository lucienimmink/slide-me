import decks from 'virtual:decks';
import './deck-picker.ts';
import './slide-deck.ts';

// `?deck=` names a deck in /contents or holds a URL. Without it, /contents/index.md opens if there is one.
const deck = new URLSearchParams(location.search).get('deck') ?? decks.find(({ id }) => id === 'index')?.id;

if (deck) document.body.append(Object.assign(document.createElement('slide-deck'), { deck }));
else document.body.append(document.createElement('deck-picker'));
