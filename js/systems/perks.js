// What each Origin found leaves the ship with. See data/question.js.
export const hasPerk = (save, family) => save?.rules >= 4 && (family === 'carbon' ? !!save.originFound : !!save.originsFound?.[family]);
