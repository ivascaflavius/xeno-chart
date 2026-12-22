// Encounters on first arrival at a system. Plain data: systems/events.js rolls
// and applies them.
//
// choice: { label, cost?, outcomes: [{ weight, text, fx }] }
// fx keys: any resource or mineral (signed), `reveal` (light-years charted),
// `jam` (cycles a random module is offline). One outcome = a sure thing.
// `flag` leaves a thread open: an event in FOLLOW_UPS that `needs` it can come
// back a few jumps later.
const one = (text, fx = {}) => [{ weight: 1, text, fx }];
const odds = (p, good, goodFx, bad, badFx) => [
  { weight: p, text: good, fx: goodFx }, { weight: 1 - p, text: bad, fx: badFx },
];

export const EVENTS = [
  {
    id: 'cold-freighter', title: 'A freighter, long cold',
    text: 'It turns slowly, lights out, cargo doors open. Whoever left took the lifeboats.',
    choices: [
      { label: 'Search the hold', outcomes: odds(0.65, 'Two sealed ore canisters, still racked.', { ore: 14 }, 'A pressure door gives way. You get out, minus some air.', { oxygen: -5 }) },
      { label: 'Siphon the tanks', cost: { oxygen: 2 }, outcomes: one('Dregs, but they burn.', { fuel: 5 }) },
      { label: 'Leave it be', outcomes: one('You log its position and move on.') },
    ],
  },
  {
    id: 'mayday', title: 'Mayday, very faint',
    text: 'A pod on its last battery. The voice is reading out crew names, one by one.',
    choices: [
      { label: 'Tow it to safety', cost: { fuel: 5 }, flag: 'saved-pod', outcomes: one('Three survivors. They give you their charts, every page.', { reveal: 24 }) },
      { label: 'Share your air', cost: { oxygen: 6 }, outcomes: one('They patch their scrubber and pay in hydrogen.', { hydrogen: 8 }) },
      { label: 'Keep listening, keep flying', outcomes: one('The list ends eventually.') },
    ],
  },
  {
    id: 'singing-ring', title: 'The ring is singing',
    text: 'Ice in the outer ring resonates on a clean, rising fifth. Your hull hums along.',
    choices: [
      { label: 'Record it', cost: { charge: 4 }, outcomes: one('Buried in the harmonics is a map of nearby mass.', { reveal: 20 }) },
      { label: 'Harvest the singing ice', cost: { oxygen: 3 }, outcomes: one('It stops singing the moment you cut it.', { ice: 14 }) },
    ],
  },
  {
    id: 'toll', title: 'Somebody owns this lane',
    text: 'A buoy older than your charts asks for payment. Its guns look newer.',
    choices: [
      { label: 'Pay in fuel', cost: { fuel: 4 }, outcomes: one('The buoy thanks you in nine languages.') },
      { label: 'Run it', flag: 'ran-toll', outcomes: odds(0.55, 'It fires late. You were already gone.', {}, 'A clean hit on engineering.', { jam: 4 }) },
      { label: 'Argue the paperwork', cost: { charge: 3 }, outcomes: odds(0.5, 'You find a loophole. It refunds the last traveller, to you.', { hydrogen: 6 }, 'It is not persuaded. You pay anyway.', { fuel: -4 }) },
    ],
  },
  {
    id: 'garden', title: 'An untended garden',
    text: 'A glass station, empty of people, full of leaves pressed against every window.',
    choices: [
      { label: 'Pick what is ripe', outcomes: one('Fruit you have no name for. The crew names it.', { food: 6 }) },
      { label: 'Vent the greenhouse into your tanks', flag: 'killed-garden', outcomes: one('Green, damp, breathable air.', { oxygen: 9 }) },
      { label: 'Take cuttings and time', cost: { oxygen: 3 }, outcomes: one('The bay smells like rain for a week.', { food: 14 }) },
    ],
  },
  {
    id: 'mirror-ship', title: 'A ship like yours',
    text: 'Same hull. Same name on the bow. It mirrors your course, one second late.',
    choices: [
      { label: 'Hail it', outcomes: odds(0.6, 'Your own voice reads you coordinates you have not visited yet.', { reveal: 26 }, 'Your own voice asks you to stop. Something shorts out.', { charge: -8 }) },
      { label: 'Break away hard', cost: { fuel: 3 }, outcomes: one('It does not follow. You check the mirrors for hours.') },
    ],
  },
  {
    id: 'probe', title: 'An old survey probe',
    text: 'Still working. Still sending. Nobody has answered it in four hundred years.',
    choices: [
      { label: 'Download its log', cost: { charge: 3 }, outcomes: one('Four centuries of patient measurement, now yours.', { reveal: 22 }) },
      { label: 'Salvage the fuel cell', cost: { oxygen: 2 }, outcomes: one('It goes quiet mid-sentence.', { charge: 10 }) },
      { label: 'Answer it', flag: 'answered-probe', outcomes: one('It replies: ACKNOWLEDGED. CONTINUING. You feel better for a while.', { food: 1 }) },
    ],
  },
  {
    id: 'comet', title: 'Comet inbound',
    text: 'A clean one, throwing ice for a million kilometres. You could ride its tail.',
    choices: [
      { label: 'Fly the tail with scoops open', outcomes: odds(0.7, 'The bays fill with powder.', { ice: 16, water: 5 }, 'A chunk the size of a door takes out a coupling.', { ice: 8, jam: 3 }) },
      { label: 'Trail it at a distance', outcomes: one('A slow, safe dusting.', { ice: 5 }) },
    ],
  },
  {
    id: 'stowaway', title: 'Something in the vents',
    text: 'Small, warm and fast. The hydroponics tray has bite marks.',
    choices: [
      { label: 'Feed it', cost: { food: 3 }, flag: 'fed-stowaway', outcomes: one('It brings you gifts now. Mostly bolts. One of them is a fuel valve you had given up on.', { fuel: 6 }) },
      { label: 'Trap it', outcomes: odds(0.5, 'Caught, and released on the next quiet moon.', {}, 'It chews through a relay on its way out.', { jam: 3 }) },
    ],
  },
  {
    id: 'static-choir', title: 'The static has words in it',
    text: 'Under the star noise, a repeating phrase. It speeds up when you turn toward it.',
    choices: [
      { label: 'Follow the voice', cost: { fuel: 3 }, outcomes: odds(0.6, 'A beacon, sunk in dust, broadcasting a chart.', { reveal: 28 }, 'Nothing there. The phrase was your own transponder.', {}) },
      { label: 'Filter it out', outcomes: one('Silence costs nothing.') },
    ],
  },
  {
    id: 'miners', title: 'Miners on strike',
    text: 'Forty ships parked in formation, spelling something rude at a company that no longer exists.',
    choices: [
      { label: 'Tell them the company is gone', outcomes: odds(0.6, 'A long pause. Then they give you the stockpile.', { ore: 16 }, 'A long pause. They would like to see that in writing.', { oxygen: -2 }) },
      { label: 'Join the picket for a shift', cost: { food: 3 }, outcomes: one('Best soup in the sector. They top up your tanks.', { fuel: 8 }) },
    ],
  },
  {
    id: 'sleeping-swarm', title: 'A swarm, asleep',
    text: 'Ten thousand machine eyes, all shut, clustered around the warmth of your engines.',
    choices: [
      { label: 'Drift out on thrusters', cost: { oxygen: 3 }, outcomes: one('Not one of them stirs.') },
      { label: 'Harvest a few', outcomes: odds(0.45, 'Each one is a perfect little battery.', { charge: 14 }, 'They wake up politely, and take your spare cells.', { charge: -9 }) },
    ],
  },
  {
    id: 'cartographer', title: 'Another chartmaker',
    text: 'She has been out here thirty years and wants to compare notes.',
    choices: [
      { label: 'Trade maps', cost: { charge: 2 }, flag: 'chartmaker', outcomes: one('Her handwriting is terrible. Her charts are not.', { reveal: 22 }) },
      { label: 'Trade supplies', cost: { food: 4 }, outcomes: one('She has more hydrogen than sense.', { hydrogen: 9 }) },
      { label: 'Ask about the Origin', cost: { charge: 3 }, outcomes: one('"Follow the simple things," she says. "They have not moved far." She marks a few on your map.', { reveal: 28 }) },
    ],
  },
  {
    id: 'solar-sail', title: 'A sail with no ship',
    text: 'Forty square kilometres of silver film, still catching light, still going somewhere.',
    choices: [
      { label: 'Cut a panel for your array', cost: { oxygen: 3 }, outcomes: one('Your charge meter has never looked so healthy.', { charge: 12 }) },
      { label: 'Ride in its lee', cost: { food: 2 }, outcomes: one('Free distance is as good as fuel.', { fuel: 6 }) },
    ],
  },
  {
    id: 'mist', title: 'Edible fog',
    text: 'The analyser insists this cloud is mostly sugar.',
    choices: [
      { label: 'Open the scoops', outcomes: odds(0.75, 'It is mostly sugar.', { food: 10 }, 'It is mostly sugar, and entirely stuck to the intakes.', { food: 4, jam: 3 }) },
      { label: 'Take water only', cost: { charge: 2 }, outcomes: one('Sweet, but it filters.', { water: 10 }) },
    ],
  },
  {
    id: 'monolith', title: 'A door in open space',
    text: 'A frame, a handle, no walls. It is slightly ajar.',
    choices: [
      { label: 'Open it', outcomes: odds(0.5, 'On the other side: this same place, with fuller tanks.', { fuel: 9 }, 'On the other side: this same place, an hour older.', { oxygen: -4, food: -4 }) },
      { label: 'Close it', outcomes: one('It clicks shut. Somewhere, somebody says thank you.', { hydrogen: 4 }) },
    ],
  },
  {
    id: 'debris', title: 'A battle nobody won',
    text: 'Two fleets, ground down to the same grey gravel.',
    choices: [
      { label: 'Sift for metal', cost: { oxygen: 3 }, outcomes: one('More than enough to feed the refinery.', { ore: 13 }) },
      { label: 'Look for live reactors', outcomes: odds(0.5, 'One, still ticking over.', { charge: 16 }, 'One, ticking down. You leave in a hurry.', { fuel: -5 }) },
    ],
  },
  {
    id: 'whale', title: 'Something enormous passes',
    text: 'It takes eleven minutes to go by. It has an eye. The eye is kind.',
    choices: [
      { label: 'Follow in its wake', cost: { fuel: 2 }, outcomes: one('It leads you past every star it knows.', { reveal: 30 }) },
      { label: 'Hold still', cost: { food: 2 }, outcomes: one('It breathes out as it leaves. Your tanks fill with clean oxygen.', { oxygen: 10 }) },
    ],
  },
  {
    id: 'vending', title: 'A vending machine',
    text: 'Bolted to an asteroid. Fully stocked. It takes charge.',
    choices: [
      { label: 'Buy a meal', cost: { charge: 5 }, outcomes: one('Noodles. Somehow still hot.', { food: 9 }) },
      { label: 'Buy the mystery item', cost: { charge: 5 }, outcomes: odds(0.6, 'A canister of hydrogen and a sticker.', { hydrogen: 9 }, 'A sticker.', {}) },
      { label: 'Kick it', outcomes: odds(0.4, 'It drops a fuel cell. You feel seen.', { fuel: 6 }, 'It kicks back.', { charge: -4 }) },
    ],
  },
  {
    id: 'quarantine', title: 'Quarantine beacon',
    text: 'DO NOT APPROACH, in letters a kilometre high. Behind it, an intact fuel depot.',
    choices: [
      { label: 'Approach', outcomes: odds(0.6, 'The sickness died out long ago. The fuel did not.', { fuel: 13 }, 'Something is eating the air filters.', { fuel: 6, oxygen: -8 }) },
      { label: 'Do as you are told', outcomes: one('A drone rewards you with a sealed ration pack.', { food: 5 }) },
    ],
  },
  {
    id: 'pilgrims', title: 'Pilgrims',
    text: 'A slow convoy, singing. They are looking for the first living thing.',
    choices: [
      { label: 'Compare notes', cost: { charge: 3 }, outcomes: one('They have walked past more stars than you have scanned.', { reveal: 22 }) },
      { label: 'Give them food', cost: { food: 5 }, flag: 'fed-pilgrims', outcomes: one('They bless your engines, and quietly fill them.', { fuel: 11 }) },
    ],
  },
  {
    id: 'ghost-dock', title: 'The dock lights come on',
    text: 'A station with no crew guides you in, polishes your hull and asks how you slept.',
    choices: [
      { label: 'Accept a refit', flag: 'ghost-dock', outcomes: one('Every bay topped up with hydrogen, no charge. For now.', { hydrogen: 8 }) },
      { label: 'Accept a hot meal', cost: { charge: 3 }, outcomes: one('The chairs were set for nine.', { food: 8, oxygen: 4 }) },
    ],
  },
  {
    id: 'crystal', title: 'It grows toward light',
    text: 'A crystal reef, spreading along the edge of an ice field. It leans at your floodlamps.',
    choices: [
      { label: 'Feed it light, take what sheds', cost: { charge: 5 }, outcomes: one('It drops ice and something better.', { ice: 10, hydrogen: 6 }) },
      { label: 'Break off a branch', outcomes: odds(0.5, 'Dense, clean fuel stock.', { ore: 15 }, 'It rings. Your instruments go blind for a while.', { ore: 6, charge: -7 }) },
    ],
  },
  {
    id: 'race', title: 'You have been challenged',
    text: 'A tiny, spotless racing yacht. The pilot sounds about twelve.',
    choices: [
      { label: 'Race', cost: { fuel: 3 }, flag: 'raced', outcomes: odds(0.5, 'You win by a nose. She pays up, furious.', { hydrogen: 12 }, 'You lose by a system. She sends condolences.', {}) },
      { label: 'Let her win', outcomes: one('She knows. She gives you half her lunch anyway.', { food: 4 }) },
    ],
  },
  {
    id: 'lighthouse', title: 'The lighthouse keeper',
    text: 'One person, one lamp, one very long posting. He would like some company.',
    choices: [
      { label: 'Stay for dinner', cost: { food: 3 }, outcomes: one('He turns the lamp outward and shows you what he has been watching.', { reveal: 26 }) },
      { label: 'Fix his heating', cost: { charge: 4 }, outcomes: one('He insists you take the spare tank.', { fuel: 10 }) },
      { label: 'Wave', outcomes: one('He waves back until you are out of sight.') },
    ],
  },
  {
    id: 'leak', title: 'A hiss behind panel nine',
    text: 'Small leak. Awkward place. Losing air while you read this.',
    choices: [
      { label: 'Suit up and weld it', cost: { oxygen: 2 }, outcomes: one('Clean seam. You sign it.') },
      { label: 'Foam it', outcomes: odds(0.6, 'Ugly, but it holds.', {}, 'It holds until it does not.', { oxygen: -7 }) },
    ],
  },
  {
    id: 'seedship', title: 'A seedship, off course',
    text: 'Ten million embryos, a patient computer, and the wrong star.',
    choices: [
      { label: 'Correct its heading', cost: { charge: 5 }, flag: 'seedship', outcomes: one('It shares its survey of every world it rejected.', { reveal: 30 }) },
      { label: 'Give it fuel', cost: { fuel: 5 }, outcomes: one('It pays in oxygen and food, more than it should.', { oxygen: 9, food: 9 }) },
    ],
  },
  {
    id: 'gravity', title: 'Down is the wrong way',
    text: 'A knot in space. Everything loose drifts toward a corner of the cabin that is not a corner.',
    choices: [
      { label: 'Slingshot around it', outcomes: odds(0.65, 'You come out faster and fuller than you went in.', { fuel: 9 }, 'You come out sideways.', { jam: 3 }) },
      { label: 'Measure it', cost: { charge: 3 }, outcomes: one('The lensing shows you what lies behind the dust.', { reveal: 24 }) },
    ],
  },
  {
    id: 'auction', title: 'A silent auction',
    text: 'Seven ships you cannot see are bidding on a lot you cannot identify.',
    choices: [
      { label: 'Bid fuel', cost: { fuel: 5 }, outcomes: odds(0.6, 'Sold. It is hydrogen, a lot of it.', { hydrogen: 14 }, 'Outbid. The fee is not refundable.', {}) },
      { label: 'Watch', outcomes: one('You learn that lot four was a moon.') },
    ],
  },
  {
    id: 'letter', title: 'Mail for you',
    text: 'A courier drone with your ship\'s name on the parcel. The postmark is next year.',
    choices: [
      { label: 'Open it', flag: 'opened-letter', outcomes: one('A note in your handwriting: "You will want these. Remember to send them."', { fuel: 4, charge: 4, oxygen: 4 }) },
      { label: 'Return to sender', outcomes: one('The drone hesitates, then leaves you its battery.', { charge: 9 }) },
    ],
  },
];

// Threads that come back. Each needs a flag set by an earlier choice.
export const FOLLOW_UPS = [
  {
    id: 'pod-returns', needs: 'saved-pod', title: 'Three familiar voices',
    text: 'The survivors you towed have a ship of their own now. They named it after yours.',
    choices: [
      { label: 'Take what they offer', outcomes: one('Fuel, food, and a photograph you keep.', { fuel: 10, food: 6 }) },
      { label: 'Ask them to scout ahead', outcomes: one('They are gone two days, and come back with charts and a great many opinions.', { reveal: 32 }) },
    ],
  },
  {
    id: 'toll-returns', needs: 'ran-toll', title: 'The buoy has friends',
    text: 'Four of them, in a neat line across the lane. They have your registration.',
    choices: [
      { label: 'Pay what you owe, with interest', cost: { fuel: 6 }, outcomes: one('They thank you in nine languages and hand over a receipt.') },
      { label: 'Run it again', outcomes: odds(0.4, 'They fire late, all four. It must be the model.', { hydrogen: 5 }, 'They have been practising.', { jam: 5, oxygen: -3 }) },
    ],
  },
  {
    id: 'garden-returns', needs: 'killed-garden', title: 'The gardener is back',
    text: 'She found her station dark and every leaf black. She has followed your exhaust ever since.',
    choices: [
      { label: 'Replant it with her', cost: { water: 6, food: 3 }, outcomes: one('It takes all day. She gives you the first cuttings and, slowly, a smile.', { food: 12, oxygen: 6 }) },
      { label: 'Say it was already dead', outcomes: odds(0.35, 'She wants to believe you. She leaves.', {}, 'She does not believe you. She takes back the air.', { oxygen: -7 }) },
    ],
  },
  {
    id: 'probe-returns', needs: 'answered-probe', title: 'ACKNOWLEDGED',
    text: 'The old probe again, a long way from where you left it. It has been looking for you, to report.',
    choices: [
      { label: 'Listen to all of it', cost: { charge: 3 }, outcomes: one('Every star it passed on the way, in order, with notes.', { reveal: 36 }) },
      { label: 'Tell it that it may rest', outcomes: one('QUERY: REST? A long pause. ACKNOWLEDGED. It leaves you its cells.', { charge: 14 }) },
    ],
  },
  {
    id: 'stowaway-returns', needs: 'fed-stowaway', title: 'It is pulling at your sleeve',
    text: 'The creature from the vents, very insistent, wants you to look at the coolant line.',
    choices: [
      { label: 'Look', cost: { oxygen: 1 }, outcomes: one('A crack, a day from failing. Behind it, a nest lined with your missing hydrogen seals.', { hydrogen: 9 }) },
      { label: 'Give it a biscuit instead', cost: { food: 1 }, outcomes: one('It eats the biscuit. Then the coolant line goes.', { jam: 3 }) },
    ],
  },
  {
    id: 'chartmaker-returns', needs: 'chartmaker', title: 'The chartmaker, again',
    text: 'She has been checking your work. There is red ink.',
    choices: [
      { label: 'Take the corrections', outcomes: one('She is right about all of it, and has added a page.', { reveal: 30 }) },
      { label: 'Correct hers', cost: { charge: 4 }, outcomes: one('A silence. A laugh. She has not been corrected in thirty years, and pays for the pleasure.', { hydrogen: 10, fuel: 4 }) },
    ],
  },
  {
    id: 'pilgrims-return', needs: 'fed-pilgrims', title: 'The convoy has grown',
    text: 'The pilgrims you fed are forty ships now. You are in one of the songs.',
    choices: [
      { label: 'Stay for the singing', cost: { food: 2 }, outcomes: one('They fill your tanks while you are not looking.', { fuel: 9, oxygen: 6 }) },
      { label: 'Ask where they have already looked', outcomes: one('Everywhere behind them, it turns out. They mark it all down for you.', { reveal: 34 }) },
    ],
  },
  {
    id: 'dock-returns', needs: 'ghost-dock', title: 'An invoice',
    text: 'The empty station, or one just like it. The lights come on. A small slot opens, and waits.',
    choices: [
      { label: 'Pay in ore', cost: { ore: 8 }, outcomes: one('The slot closes, satisfied. It polishes the hull again.', { charge: 8 }) },
      { label: 'Leave a kind review', outcomes: odds(0.5, 'The lights blink twice. You are forgiven.', {}, 'The docking clamps disagree.', { jam: 4 }) },
    ],
  },
  {
    id: 'race-returns', needs: 'raced', title: 'Rematch',
    text: 'The same spotless yacht. The pilot has had growth spurts and engine upgrades.',
    choices: [
      { label: 'Race for real', cost: { fuel: 4 }, outcomes: odds(0.45, 'By a hull. She salutes, and pays double.', { hydrogen: 16 }, 'Not even close. She waits at the line with soup.', { food: 5 }) },
      { label: 'Trade engine secrets', cost: { charge: 3 }, outcomes: one('Hers involve a hairdryer. They work.', { fuel: 9 }) },
    ],
  },
  {
    id: 'letter-returns', needs: 'opened-letter', title: 'You owe yourself a parcel',
    text: 'The courier drone is here for a pickup. The label is in your handwriting, addressed to last month.',
    choices: [
      { label: 'Send the supplies back', cost: { fuel: 4, charge: 4, oxygen: 4 }, outcomes: one('The loop closes with a small, satisfying click. Your instruments read a little truer.', { reveal: 30, hydrogen: 10 }) },
      { label: 'Keep everything', outcomes: odds(0.5, 'Nothing happens. You check your hands a few times.', {}, 'For an hour you are not sure you ever launched.', { oxygen: -5, food: -4 }) },
    ],
  },
  {
    id: 'seedship-returns', needs: 'seedship', title: 'A small blue window',
    text: 'The seedship you turned around has arrived. There is a town, and a school, and somebody waving.',
    choices: [
      { label: 'Land for a day', cost: { oxygen: 2 }, outcomes: one('Fresh bread. Children ask which star is yours.', { food: 14, oxygen: 8 }) },
      { label: 'Wave back', outcomes: one('They launch a canister after you, tied with ribbon.', { fuel: 8 }) },
    ],
  },
];

// Met in this order on the way in to the carbon Origin, at these distances.
export const APPROACH = [
  {
    id: 'approach-fossils', within: 45, title: 'A bed of small shells',
    text: 'The seabed of a world that dried out long ago. The oldest shapes here are the simplest, and they are very like what you have been sampling.',
    choices: [
      { label: 'Core the oldest layer', cost: { oxygen: 3 }, outcomes: one('Older than anything on your chart. The survey team would have wept.', { hydrogen: 8, reveal: 20 }) },
      { label: 'Fill the tanks from the brine', outcomes: one('Salt, water, and a few very patient shells.', { water: 9 }) },
    ],
  },
  {
    id: 'approach-cairn', within: 30, title: 'A cairn',
    text: 'Stones, stacked by hand on an airless moon. Others came this way, following the same thing. They left what they could spare.',
    choices: [
      { label: 'Take what you need', outcomes: one('There is a note. It says: nearly.', { fuel: 8, oxygen: 6 }) },
      { label: 'Add to it', cost: { food: 4 }, outcomes: one('You leave a tin and your name. Under the lowest stone is a map.', { reveal: 26 }) },
    ],
  },
  {
    id: 'approach-hum', within: 16, title: 'The hull is humming',
    text: 'Every sample in the hold has started to move, very slightly, in the same rhythm. Nobody aboard is talking.',
    choices: [
      { label: 'Listen', outcomes: one('You turn off everything that makes a noise, and drift, and save a little of it all.', { charge: 10, oxygen: 4 }) },
      { label: 'Fly on', outcomes: one('The crew has the engines tuned before you ask.', { fuel: 6 }) },
    ],
  },
];

// Nobody can be stuck in an encounter they cannot afford: where every choice
// costs something, there is always a way to decline.
for (const e of [...EVENTS, ...FOLLOW_UPS, ...APPROACH]) {
  if (e.choices.every((c) => c.cost)) e.choices.push({ label: 'Fly on', outcomes: one('You log it, and fly on.') });
}
