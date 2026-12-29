/* Desire, and what it costs: longer stories told in scenes, one leading into the next. Only with "Adult stories" switched on, only between adults who both want it, and only in words.
   G.next(id) goes straight on to the next scene; a number in T(G) says how far a story has come when months lie between. Every scene can be left. */
import { E, N, T, love, near, relax, risk, who, he, him, his, He, His } from './adult.js';
/* an answer that names love(G) is dropped when nobody is there any more; this one fits both */ const taken = G => !!love(G);
const on = (k, ...v) => G => v.includes(G.P.tale?.[k]), good = (G, v, r = 6) => { G.add('happy', v); relax(G, r); }, astray = G => { if (love(G) && G.P.tale?.open !== 1) { G.P.affair = true; G.P.stress += 12; } };

export const CLOSE = [
  /* ───── An evening with the one you live with ───── */
  E('c_eve', [18, 99], 0, G => { const L = love(G); return G.one([`${L.first} puts down the glass and looks at you a second longer than usual. "Come here."`, `The dishes are still in the sink. ${L.first} dries ${his(L)} hands, slowly, and does not go back to them.`, `Rain on the window. ${L.first} has ${his(L)} feet in your lap, and has stopped pretending to read.`]); }, [
    ['Take your time', G => { T(G).eve = 1; G.next('c_eve2'); return G.one([`You start with the buttons. There are seven. You stop at each one until ${love(G).first} laughs, and go on until ${he(love(G))} no longer does.`, `You kiss the neck first, then the place below the ear, and wait there. You feel ${love(G).first}'s breath change before you hear it.`]); }],
    ['Do not wait for the bedroom', G => { T(G).eve = 2; G.next('c_eve2'); return G.one(['A chair goes over. A belt lands in the salad. Neither of you looks.', `You get as far as the hall. ${love(G).first} pulls you down by the collar, onto the coats.`]); }],
    ['Say what you want', G => { T(G).eve = 3; G.bond(3); G.next('c_eve2'); return `You say it quietly, in plain words. ${love(G).first}'s ears go red. "Say that again," ${he(love(G))} says, from much closer.`; }],
    ['Only hold each other', G => { G.bond(6); good(G, 5, 10); return 'You lie on the sofa like two spoons in a drawer. It is exactly what you both needed, and nobody has to say so.'; }],
  ], { if: love }),
  E('c_eve2', [18, 99], 0, G => { const L = love(G); return { 1: `Skin and lamplight, and the window open a hand's width. ${L.first} takes your wrist and puts your hand where ${he(L)} wants it.`, 2: `There is a floorboard under your back and ${L.first}'s mouth on your collarbone. "Here?" ${he(L)} says. "Really, here?"`, 3: `${L.first} does exactly what you said, a little slower than you said it, and watches your face the whole time.` }[T(G).eve] ?? `${L.first} pulls you closer.`; }, [
    ['"Like that?"', G => { G.bond(G.int(4, 8)); good(G, 9, 9); G.next('c_eve3'); return G.one([`"Like that." After that ${love(G).first} says your name, the short one that nobody else uses, and then nothing that is a word.`, `"Slower." So you go slower, until ${love(G).first} holds on to your hair with both hands and forgets that the neighbours can hear.`]); }],
    [G => `Let ${love(G).first} lead`, G => { G.bond(G.int(4, 8)); good(G, 9, 9); G.next('c_eve3'); return G.one([`${He(love(G))} knows you better than you thought. You bite your own arm to keep quiet, and it does not help.`, `${love(G).first} holds your hands above your head and is in no hurry at all. You ask. Then you beg, laughing. Then you are not laughing.`]); }],
    ['Stop, and just look', G => { G.bond(G.int(6, 10)); good(G, 8, 9); G.next('c_eve3'); return `Every freckle, every scar. ${love(G).first} bears it for a whole minute, and then pulls you down by the neck: "Enough looking."`; }],
  ], { if: love }),
  E('c_eve3', [18, 99], 0, G => G.one([`Afterwards you lie across the bed the wrong way, out of breath, with one sheet between you. ${love(G).first} writes something on your back with one finger.`, `Afterwards. Your heart is still going. ${love(G).first} lies with ${his(love(G))} head on your stomach, and goes up and down with it.`]), [
    ['Tell a secret', G => { G.bond(G.chance(.85) ? 8 : -6); return G.one(['You have never told anybody. It turns out to be quite a small thing, once it is out.', `${love(G).first} is quiet for a while, and then tells you one back. Yours was smaller.`]); }],
    ['Again', G => { good(G, 5, 4); G.add('health', -1); return G.chance(.5) ? 'You are both late for work, and both get asked why you are smiling.' : 'You both mean it. You both fall asleep in the middle of a sentence.'; }],
    ['Fetch something to eat', G => { G.bond(3); return 'Cheese, straight from the paper, naked in the light of the fridge. You have never been so happy, or so cold.'; }],
  ], { if: love }),

  /* ───── What you like ───── */
  E('c_try', [22, 75], 1.8, G => `In bed, in the dark, ${love(G).first} says: "If I told you something that I would like, would you laugh?"`, [
    ['"No"', G => { G.bond(4); G.next('c_try2'); return `It takes ${him(love(G))} three attempts. You do not laugh. You notice that you have stopped breathing.`; }], ['Go first', G => { G.bond(6); G.next('c_try2'); return 'You say yours to the ceiling. It is quiet for a moment. "That is mine as well," says the dark.'; }], ['Laugh', G => { G.bond(-9); G.add('happy', -3); return `You did not mean it like that. ${love(G).first} turns over, and says that it was nothing.`; }],
  ], { cd: 160, if: G => love(G)?.home && love(G).bond > 45, wild: [2] }),
  E('c_try2', [22, 75], 0, G => `A silk scarf, and one rule: a single word ends it, whoever says it, at once. ${love(G).first} holds the scarf out to you. "So. What is the word?"`, [
    ['"Lasagne"', G => { G.next('c_try3'); return `"Nobody has ever said lasagne by accident," says ${love(G).first}, and ties the knot at the back of your head.`; }], ['"Geneva"', G => { G.next('c_try3'); return `"Very neutral," says ${love(G).first}. Then it goes dark, and smells of silk.`; }], ['Not tonight', G => { G.bond(5); return `"Then not tonight." ${love(G).first} winds the scarf round your neck instead, and makes you toast.`; }],
  ], { if: love }),
  E('c_try3', [22, 75], 0, 'You see nothing. You hear a drawer, bare feet, ice in a glass, and then nothing at all, for far too long.', [
    ['Hold still', G => { G.bond(9); good(G, 13, 12); return 'The ice begins at your throat and takes its time on the way down. A warm mouth follows it. You do not say the word. You say a number of others.'; }], ['Say the word', G => { G.bond(13); G.add('happy', 5); return `The scarf is off before you have finished it. ${love(G).first} holds your face in both hands. "All right?" It is. You have never trusted anybody so much.`; }],
    ['Change places', G => { G.bond(9); good(G, 12, 12); return `Now it is ${love(G).first} who cannot see you coming. You find out that you are patient, and that you are a little cruel, and that ${he(love(G))} likes both.`; }],
  ], { if: love }),

  /* ───── The portrait ───── */
  E('c_sit', [21, 72], 1.5, G => `${who(G, 'sit').n} paints people, and has asked you twice. "In a coat or in nothing, as you like. I am after the face."`, [
    ['Sit, in your coat', G => { T(G).sit = 1; G.add('happy', 4); return 'Two hours without moving. Nobody has looked at you for so long who was not a doctor.'; }], ['Sit, in nothing', G => { T(G).sit = 1; G.add('happy', 7); G.add('looks', 1); return `For ten minutes you are naked. After that you are only cold, and ${who(G, 'sit').n} brings a heater and does not make a thing of it.`; }], ['Say no', G => { T(G).sit = 9; return 'You see the poster for the exhibition in spring. You look for a face like yours.'; }],
  ], { once: true, wild: [1] }),
  E('c_sit2', [21, 74], 8, G => `The sixth sitting. Rain on the glass roof. ${who(G, 'sit').n} has not touched the canvas for ten minutes, and neither of you has mentioned it.`, [
    ['Cross the room', G => { astray(G); T(G).sit = 3; G.next('c_sit3'); const w = who(G, 'sit'); return `${w.n} has paint up to the elbows, and holds ${his(w)} hands away from you. "Yes?" ${he(w)} says. You say yes, and the hands come down.`; }],
    ['Ask about the picture', G => { T(G).sit = 2; G.add('happy', 5); return '"It is finished," says the voice behind the easel. "It has been finished since March."'; }], ['Put your coat on', G => { T(G).sit = 2; G.bond(3); return 'You walk home through the rain, very much awake.'; }],
  ], { once: true, if: on('sit', 1), wild: [0] }),
  E('c_sit3', [21, 74], 0, 'The floor of a studio is cold, and then it is not. There is a blue handprint on your hip, another on your ribs, and the third is still being made.', [
    ['Leave some yourself', G => { good(G, 13, 12); risk(G, .04); const w = who(G, 'sit'); return `You use both hands, and then you do not only use your hands. By morning you both look like a map. It takes soap, a brush and a lot of laughing to get ${w.n} clean.`; }],
    ['Close your eyes', G => { good(G, 12, 14); risk(G, .04); return 'So you only feel it: breath, a cold brush handle, a warm mouth, the rain getting louder or you getting louder. When you open them it is light, and somebody is drawing you asleep.'; }],
  ]),
  E('c_sit4', [21, 76], 7, G => T(G).sit === 3 ? `The portrait hangs in a window in the middle of town. It is you, beyond any doubt, with a blue handprint on the hip.${love(G) ? ` ${love(G).first} has stopped in front of it.` : ''}` : 'The portrait hangs in a window in the middle of town. It is you, and you look like somebody who is about to say something.', [
    [G => `Buy it, ${G.money(2400)}`, G => { G.gain(-2400); T(G).sit = 9; G.P.things.push({ n: 'a portrait of yourself', v: 3200 * G.rich }); G.add('happy', 7); return 'You hang it in the hall. Then in the bedroom. Then behind the wardrobe, and then in the hall.'; }, G => G.can(2400)],
    ['Let the town look', G => { T(G).sit = 9; G.fame(2); G.add('happy', 6); return 'The baker gives you an extra roll, and does not say why.'; }],
    [G => `Explain the handprint`, G => { T(G).sit = 9; G.P.affair = false; G.bond(-34); G.add('happy', -8); return `It takes one sentence. ${love(G).first} asks how big the painter's hands are, and holds up ${his(love(G))} own against the glass.`; }, G => T(G).sit === 3 && love(G) && G.P.affair],
  ], { once: true, if: G => [2, 3].includes(G.P.tale?.sit) && G.P.m - (G.P.seen.c_sit2 ?? 0) > 5 }),

  /* ───── Thursdays ───── */
  E('c_thu', [26, 66], 1.4, G => { const w = who(G, 'thu'); return `The 7.52 train. For a year the same person has sat opposite you. Today ${w.n} lifts ${his(w)} bag from the next seat, looks at the seat, and then at you.`; }, [
    ['Sit down', G => { T(G).thu = 1; G.add('happy', 6); return 'Your sleeves touch as far as the terminus. Neither of you turns a page.'; }], ['Stay where you are', G => { T(G).thu = 9; G.bond(2); return 'You read the same line eleven times.'; }],
  ], { once: true, if: G => love(G)?.home && G.P.job, wild: [0] }),
  E('c_thu2', [26, 68], 8, G => `${who(G, 'thu').n} writes a number on your ticket: 214. "Thursday, at four. I am married too. You can still throw this away."`, [
    ['Go', G => { G.P.affair = true; G.P.stress += 12; G.next('c_thu3'); return 'There is a mirror in the lift, and you do not look into it.'; }], ['Throw it away', G => { T(G).thu = 9; G.add('happy', -2); return 'You tear it into eight pieces. You remember the number anyway.'; }],
    [G => `Show it to ${love(G).first}`, G => { T(G).thu = 9; G.bond(G.chance(.6) ? 9 : -14); return `${love(G).first} reads it for a long time. "Thank you," ${he(love(G))} says. And then: "When did you last look at me as if I were a number on a ticket?"`; }],
  ], { once: true, if: G => love(G) && G.P.tale?.thu === 1, wild: [0] }),
  E('c_thu3', [26, 68], 0, G => `Room 214. The curtain does not quite close. Neither of you has switched on the lamp, and ${who(G, 'thu').n}'s hands shake as much as yours do.`, [
    [G => `Kiss ${him(who(G, 'thu'))}`, G => { good(G, 12, 4); risk(G, .04); G.next('c_thu4'); return 'It is not gentle. A year of mornings goes into it. You still have your coat on when your back meets the door, and then you do not.'; }],
    ['Put your ring on the table', G => { good(G, 9, 2); risk(G, .04); G.next('c_thu4'); return 'It makes a small sound on the glass. After that there is only breathing, a train now and then, and two names, used carefully, like something borrowed.'; }],
    ['Only talk', G => { T(G).thu = 9; G.P.affair = false; G.add('happy', 5); return 'You sit on the edge of the bed and tell each other about your marriages until the hour is up. You have not been so naked in years.'; }],
  ]),
  E('c_thu4', [26, 68], 0, G => { const w = who(G, 'thu'); return `Afterwards ${w.n} lies with one ear on your chest. "It is going like a burglar," ${he(w)} says. It is twenty to six, and you are expected at half past.`; }, [
    ['"Next Thursday"', G => { T(G).thu = 2; return 'You wash with the hotel soap, and then with water, so as not to smell of hotel soap.'; }], ['"Never again"', G => { T(G).thu = 3; G.add('happy', -5); return 'You both nod. You kiss once more to seal it, and miss two trains.'; }],
  ]),
  E('c_thu5', [26, 70], 7, G => `Eleven Thursdays. ${who(G, 'thu').n} buttons ${his(who(G, 'thu'))} shirt, stops halfway, and asks what this is.`, [
    ['"Love"', G => { T(G).thu = 4; G.add('happy', 6); G.P.stress += 10; return 'The word stays in the room like smoke. You can smell it on your clothes all evening.'; }], ['"Thursday"', G => { T(G).thu = 3; G.add('happy', -8); return `${who(G, 'thu').n} nods, does up the last button, and folds both towels.`; }],
  ], { once: true, if: G => love(G) && G.P.tale?.thu === 2 }),
  E('c_thu6', [26, 72], 6, G => { const L = love(G); return `${L.first} sits at the kitchen table without a light, with a hotel bill in front of ${him(L)}. "Two hundred and fourteen," ${he(L)} says. "Is it a nice room?"`; }, [
    ['Tell all of it', G => { T(G).thu = 9; G.P.affair = false; G.add('happy', -12); G.bond(-30); return `${love(G).first} asks only small things: which side, what music, whether you laughed. When the birds start you are both still at the table. That is all you know for now.`; }],
    ['Lie', G => { T(G).thu = 9; G.P.stress += 18; G.bond(-16); return `It is a good lie. ${love(G).first} helps you with it, hands you the missing pieces one by one, and cries.`; }],
    [G => `Say that you are leaving`, G => { const n = love(G).first; T(G).thu = 8; G.P.affair = false; G.W.split('You left'); G.add('happy', -10); return `${n} looks almost relieved. Then ${n} throws the lamp, which you chose together, and misses you on purpose.`; }],
  ], { once: true, if: G => love(G) && [3, 4].includes(G.P.tale?.thu) }),
  E('c_thu7', [26, 75], 7, G => `A flat with two chairs. ${who(G, 'thu').n} did not leave anybody for you, and rings to say so. "I thought that you knew."`, [
    ['Hang up', G => { T(G).thu = 9; G.add('happy', -16); return 'You sit on one chair, and later on the other.'; }], ['Take the 7.52', G => { T(G).thu = 9; G.add('happy', -9); G.add('smart', 2); return 'The seat is free. The bag is on it. You go and stand by the door.'; }],
  ], { once: true, if: on('thu', 8) }),

  /* ───── Nine hours away ───── */
  E('c_far', [22, 62], 1.3, G => `${love(G).first} is offered half a year in a city nine hours away. ${He(love(G))} has already looked up the flights, and says that ${he(love(G))} has not.`, [
    ['"Go"', G => { T(G).far = 1; G.bond(5); G.add('happy', -4); return 'At the airport you do it quickly, like a plaster. It does not work with people.'; }], ['"Stay"', G => { T(G).far = 9; G.bond(-9); return `${love(G).first} stays. In the evenings ${he(love(G))} sometimes says what time it is there.`; }],
  ], { once: true, if: G => love(G)?.home }),
  E('c_far2', [22, 63], 9, G => `One in the morning. ${love(G).first}'s voice is nine hours away, and right in your ear. "What are you wearing?" And then: "No. The truth."`, [
    ['The truth', G => { G.bond(9); good(G, 10, 10); T(G).far = 2; return `"Your old jumper." A pause. "Only that?" You switch off the light and tell ${him(love(G))} the rest, slowly, and what your hand is doing, and listen to ${love(G).first} forget to answer.`; }],
    ['Lie magnificently', G => { G.bond(7); good(G, 8, 8); T(G).far = 2; return 'You describe a thing with straps, a balcony and a horse. You both laugh until the neighbour knocks.'; }], ['You are tired', G => { G.bond(-8); T(G).far = 2; return '"Of course," says the voice, at once, and very politely.'; }],
  ], { once: true, if: G => love(G) && G.P.tale?.far === 1 }),
  E('c_far3', [22, 64], 9, G => `The arrivals hall. ${love(G).first} has lost weight and gained a scarf. You stand in front of each other and are suddenly shy.`, [
    ['Take it slowly', G => { T(G).far = 9; G.bond(11); good(G, 11, 12); return 'You have to learn each other again, from the top down. It takes the whole weekend, and you do it thoroughly.'; }], ['Do not even reach the motorway', G => { T(G).far = 9; G.bond(9); good(G, 13, 12); return 'Level four of the car park. The windows steam up. A guard knocks with his torch, looks at the sky, and says very kindly: "Fifteen minutes."'; }],
    ['Ask about the scarf', G => { T(G).far = 9; G.bond(-10); G.add('happy', -6); return 'It was a present. You drive home and talk about the weather in two places.'; }],
  ], { once: true, if: G => love(G) && G.P.tale?.far === 2 && G.P.m - (G.P.seen.c_far ?? 0) > 5 }),

  /* ───── With the light on ───── */
  E('c_light', [45, 88], 1.8, G => `You have begun to undress in the dark. ${love(G).first} has noticed, and has not said anything for a year. Tonight ${he(love(G))} leaves the lamp on.`, [
    ['Leave it on', G => { G.next('c_light2'); return 'You stand there with your shirt in your hands. It is the longest second of the winter.'; }], ['Switch it off', G => { G.bond(-4); return 'The dark is kind, and a little lonely.'; }], [G => `"What do you see?"`, G => { G.next('c_light2'); return `"Give me a minute," says ${love(G).first}, and puts ${his(love(G))} glasses on.`; }],
  ], { once: true, if: G => love(G)?.home }),
  E('c_light2', [45, 88], 0, G => { const L = love(G); return `${L.first} looks at you the way one looks at a house one has lived in for years, and still does. Then ${he(L)} kisses the exact place that you always cover first.`; }, [
    [G => `Let ${him(love(G))}`, G => { G.bond(14); good(G, 14, 14); return `The belly, the scar, the soft place under the arm: everything that you apologise for, one after another, and without hurry. You cry a little. ${love(G).first} asks whether to stop. You say: do not dare.`; }],
    ['Do the same', G => { G.bond(14); good(G, 13, 14); return `${love(G).first} has a list too. It takes half the night to get through both. Your knees crack like firewood, and nobody minds.`; }],
  ], { if: love }),

  /* ───── The slow lane ───── */
  E('c_late', [66, 95], 5, G => { const w = who(G, 'late'); return `The baths, Wednesday, the slow lane. ${w.n} is seventy-three, swims with ${his(w)} chin up, and has now overtaken you for the third time. On purpose.`; }, [
    ['Share your flask', G => { T(G).late = 1; G.add('happy', 9); return 'It is mostly tea. You sit on the warm bench with your towels, and your shoulders touch, and stay.'; }], ['Swim faster', G => { T(G).late = 1; G.add('health', 3); G.add('happy', 5); return 'You win, and have to hold on to the edge. "Was it worth it?" It was.'; }], ['Change to Tuesdays', G => { T(G).late = 9; G.add('happy', -6); return 'On Tuesdays there is nobody in the slow lane.'; }],
  ], { once: true, if: G => !love(G) }),
  E('c_late2', [66, 97], 9, G => `The first night takes some planning: two pairs of glasses, one bad hip, pills at nine. ${who(G, 'late').n} sits on the edge of your bed. "It has been eleven years. I may have forgotten how."`, [
    ['"So have I"', G => { T(G).late = 2; good(G, 18, 20); G.add('health', 3); return 'You find out together. It is slow and funny, there is a pillow under the hip, and then for a while it is not funny at all. "Well," says the dark. "One does not forget."'; }], ['Hold hands first', G => { T(G).late = 2; good(G, 15, 20); return 'You lie on your backs like two people on a tomb, holding hands, until one of you starts to laugh. The rest comes by itself, towards morning.'; }],
  ], { once: true, if: G => !love(G) && G.P.tale?.late === 1 }),
  E('c_late3', [66, 99], 6, 'Your family has found a second toothbrush in your bathroom, and would like to talk about it.', [
    ['"There is also a second pillow"', G => { T(G).late = 9; G.add('happy', 10); return 'Somebody drops a spoon. Somebody else, the youngest, starts to clap.'; }], ['Say that it is for the dentures', G => { T(G).late = 9; G.add('happy', 4); return 'You do not have dentures. They let it go.'; }],
  ], { once: true, if: on('late', 2) }),

  /* ───── By the hour ───── */
  E('c_hour', [25, 78], 1.3, G => `Nobody has touched you for a year, apart from the hairdresser. You have a number, a friendly voice, and a price: ${G.money(300)}.`, [
    ['Make an appointment', G => { G.gain(-300); T(G).hour = 1; G.next('c_hour2'); return 'You clean the flat twice. You buy flowers, and then hide the flowers.'; }, G => G.can(300)], ['Ring an old friend instead', G => { T(G).hour = 9; G.add('happy', 6); return 'You say it as a joke. Your friend does not laugh, and comes round, and hugs you in the doorway for a very long time.'; }], ['Go to the hairdresser', G => { T(G).hour = 9; G.gain(-30); G.add('looks', 2); return '"The usual?" The hands are warm. You close your eyes.'; }],
  ], { once: true, if: G => !love(G), wild: [0] }),
  E('c_hour2', [25, 78], 0, G => { const w = who(G, 'hour'); return `${w.n} is thirty-six, takes off a watch and puts it where you can both see it. "Tell me what you do not want. Then I tell you what I do not want. Then we have a nice time."`; }, [
    ['"I have forgotten how"', G => { good(G, 13, 16); return `"Bodies remember," says ${who(G, 'hour').n}, and starts with your shoulders. ${His(who(G, 'hour'))} hands know where they are going. For one hour you are not a problem that has to be solved.`; }], ['"Only hold me"', G => { good(G, 11, 18); return 'Nobody laughs. You lie there with a heartbeat against your back that is not yours. After ten minutes you cry, and after twenty you sleep.'; }],
  ]),
  E('c_hour3', [25, 79], 6, G => `Your fifth appointment. You no longer hide the flowers. ${who(G, 'hour').n} puts them in water and says nothing.`, [
    ['Ask about dinner', G => { T(G).hour = 9; G.add('happy', -8); G.add('smart', 3); return `"That is the one thing I do not sell," says ${who(G, 'hour').n}, very kindly. "But you should ask somebody. You are good at it now."`; }], ['Say thank you, and goodbye', G => { T(G).hour = 9; G.add('happy', 7); return `${who(G, 'hour').n} kisses you on the forehead, and leaves the watch off for the last five minutes.`; }], ['Book the sixth', G => { T(G).hour = 9; G.gain(-300); G.add('happy', 3); return 'It is a good hour. The rest of the week has a hundred and sixty-seven of the others.'; }],
  ], { once: true, if: G => !love(G) && G.P.tale?.hour === 1 }),

  /* ───── The box of tissues ───── */
  E('c_pos', [18, 68], 1.2, 'The clinic wants you to come in, and will not say why on the phone. The doctor has put a box of tissues within reach. You have HIV.', [
    ['Ask everything', G => { T(G).pos = 1; G.P.stress += 14; G.add('smart', 3); return '"One pill a day. You will grow as old as you would have anyway. In about six months you cannot pass it on to anybody." You ask her to say the last part again.'; }], ['Walk out', G => { T(G).pos = 2; G.P.stress += 24; G.add('health', -8); G.add('happy', -14); return 'You walk to the end of the tram line, and then back along the rails. You tell nobody. You look it up at night, and close it again.'; }],
  ], { once: true, if: G => G.P.affair || G.P.seen.g_night !== undefined || G.P.seen.g_test !== undefined }),
  E('c_pos1', [18, 80], 9, 'You have lost nine kilos and told everybody that it is running. The box of tissues is still on that desk.', [
    ['Go back', G => { T(G).pos = 1; G.add('health', 10); G.add('happy', 5); return '"I kept your appointment open," says the doctor. "Every week." The first pill is smaller than you had thought.'; }], ['Not yet', G => { G.add('health', -18); return 'You buy a belt.'; }],
  ], { cd: 6, if: on('pos', 2) }),
  E('c_pos2', [18, 80], 8, G => love(G) ? `Eleven at night. ${love(G).first} is brushing ${his(love(G))} teeth. There will not be a good moment, so it might as well be this one.` : 'Somebody nice is standing very close to you, with one hand already on your cheek. There will not be a better moment to say it, and there will not be a worse one.', [
    ['Say it', G => { T(G).pos = 3; if (taken(G)) { G.bond(G.chance(.7) ? 8 : -26); return 'The tap runs for a long time. Then come the questions, one after another, and you know all the answers. You get tested together on Monday. One line. You sit down on the kerb outside.'; } G.add('happy', G.chance(.65) ? 9 : -9); return '"Thank you for telling me." A long breath. "Is a kiss all right?" It always was.'; }],
    ['Say nothing', G => { T(G).pos = 4; G.P.stress += 20; G.bond(-6); G.add('happy', -12); return 'You move away, and blame a headache. You lie awake with it, and it is not in your head.'; }],
  ], { once: true, if: on('pos', 1) }),
  E('c_pos3', [18, 90], 6, 'A sheet of paper from the laboratory. Behind your number stands one word: undetectable.', [
    ['Frame it', G => { T(G).pos = 9; G.add('happy', 14); G.add('health', 6); relax(G, 24); return 'It hangs in the bathroom, next to the mirror. Visitors think that it is a joke about ghosts.'; }], ['Ring the one you have not told', G => { T(G).pos = 9; G.add('happy', 12); relax(G, 26); near(G.kin('mother') ?? G.sib(), 12); return '"I know," says the voice on the phone. "I have known since the running. I was waiting for you."'; }],
  ], { once: true, if: G => [3, 4].includes(G.P.tale?.pos) && G.P.m - (G.P.seen.c_pos ?? 0) > 6 }),

  /* ───── What she said ───── */
  E('c_said', [19, 75], 1.2, 'Your friend Ines rings, from a bathroom, whispering. "I said no. I said it clearly, and he did not stop. He is your friend too."', [
    ['Go to her, now', G => { T(G).said = 1; G.add('happy', -8); return 'You sit on the edge of the bath. You ask what she wants to do now, and then you do exactly that, in that order, until it is light.'; }], ['"Are you sure?"', G => { T(G).said = 9; G.add('happy', -16); return 'She says that it does not matter, and that you should sleep well. You hear that silence for years.'; }],
  ], { once: true }),
  E('c_said2', [19, 76], 8, 'A message from him: "She is telling people things. You know me. Beer on Friday?"', [
    ['Give it to her lawyer', G => { T(G).said = 2; G.add('smart', 2); return 'It is the third message of its kind. The others are from women whom Ines has never met.'; }], ['Go on Friday', G => { T(G).said = 2; G.add('happy', 3); if (G.chance(.45)) { G.trial('assault', 6); return 'You had only meant to talk. It is over in four seconds. It helps nobody, and Ines tells you so.'; } return 'You ask him, once, to say what happened. He starts to explain what she was wearing. You leave the beer, and your telephone has recorded all of it.'; }],
    ['Do not answer', G => { T(G).said = 2; G.P.stress += 6; return 'He writes twice more. Then he writes to the others.'; }],
  ], { once: true, if: on('said', 1), wild: [1] }),
  E('c_said3', [19, 78], 9, 'Fourteen months later, a court with brown chairs. Ines has asked you to sit where she can see you.', [
    ['Stay, all three days', G => { T(G).said = 9; if (G.chance(.55)) { G.add('happy', 9); return 'She says it all again, looking at you. Six years. Outside she does not cheer. She asks whether anywhere still serves breakfast.'; } G.add('happy', -8); return '"Not proven." She walks out with a straight back. In the car she says: "But I said it. Aloud, in there. Nobody can take that out again."'; }],
    ['Give evidence', G => { T(G).said = 9; G.P.stress += 14; const won = G.chance(.68); G.add('happy', won ? 10 : -8); return won ? 'They ask you for an hour what she sounded like on the phone. You tell them. Six years. Ines holds your sleeve the whole way down the stairs.' : 'They ask you how much you had had to drink. You were asleep, you say, when she rang. It is not enough. It should have been.'; }],
  ], { once: true, if: G => G.P.tale?.said === 2 && G.P.m - (G.P.seen.c_said ?? 0) >= 13 }),
];

export const EVENINGS = {
  nSlow: N('love', 'A long evening, just the two of you', 'Told in three scenes', G => love(G), G => { const L = love(G); G.next('c_eve'); return G.one([`You cook together, badly. ${L.first} leans against the counter, steals the olives, and does not help.`, `The phones are in a drawer. ${L.first} has found the good candles, and one bad one that smells of car.`, `You dance in the kitchen, to the radio, in socks. ${L.first} leads, and then you do.`]); }, 2),
};
