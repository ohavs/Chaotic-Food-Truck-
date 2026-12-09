// The sound board page (sounds.html): every sound effect with a Hebrew name and where it plays in the game, so the
// user can listen to all of them without playing. Every name in SFX_NAMES must sit in exactly one entry (a test
// checks); a new sound = a line here. Latin / numbers inside Hebrew go through L() (Unicode isolate, like LTR()).
import type { SfxName } from './sounds';

const L = (t: string) => `⁦${t}⁩`;

export interface BoardSound { he: string; where: string; files: SfxName[] }
export interface BoardGroup { id: string; he: string; color: string; sounds: BoardSound[] }

export const BOARD: BoardGroup[] = [
  { id: 'kitchen', he: 'המטבח', color: '#ff6b4a', sounds: [
    { he: 'צלייה על הגריל', where: 'מניחים קציצה או בייקון על הגריל, ושוב כשהופכים', files: ['sizzle'] },
    { he: 'רחש הגריל (רקע)', where: 'כל עוד יש בשר על הגריל, חזק יותר כשיש יותר בשר. גם השווארמה', files: ['grill'] },
    { he: 'סל הטיגון', where: 'מכניסים סל צ\'יפס לשמן', files: ['basket'] },
    { he: 'טבילה בשמן', where: 'הרגע שהסל נכנס לשמן', files: ['fryin'] },
    { he: 'בעבוע הטיגון (רקע)', where: 'כל עוד צ\'יפס או פלאפל מטוגנים', files: ['fryer'] },
    { he: 'משהו נשרף', where: 'קציצה, צ\'יפס, פלאפל או שווארמה נשרפו', files: ['burn'] },
    { he: 'עטיפה בנייר', where: 'עוטפים המבורגר או פיתה', files: ['paper'] },
    { he: 'מזיגת שתייה', where: 'כוס מתמלאת במכונת השתייה', files: ['glug'] },
    { he: 'התזת מים', where: 'שפיכה על הרצפה, כוס שעולה על גדותיה, מתז התקרה, משהו נשפך כשמנדנדים את המשאית', files: ['splash'] },
    { he: 'מכונת אספרסו', where: 'מכינים קפה בקרוואן הצוות', files: ['espresso'] },
    { he: 'מדפסת ההזמנות', where: 'לוקחים הזמנה בקופה והפתק יוצא', files: ['print'] },
    { he: 'קופה רושמת', where: 'מגישים הזמנה ומקבלים כסף', files: ['cash'] },
    { he: 'פעמון', where: 'פותחים או סוגרים את המשאית בשלט, פעמון ההזמנות בארוחת הצוות', files: ['ding'] },
    { he: 'תריס החלון', where: 'תריס הדלפק נפתח או נסגר (תחילת משמרת, הפודיום)', files: ['shutter'] },
    { he: 'חבטה', where: 'מניחים ארגז, זורקים לפח, הופכים קציצה, נחיתה על הפודיום', files: ['thump'] },
    { he: 'ניגוב במגב', where: 'מנקים כתם, שולחן או תא שירותים', files: ['mop'] },
  ] },
  { id: 'people', he: 'לקוחות וקולות', color: '#a78bfa', sounds: [
    { he: 'רטינות עמומות', where: `מתחת לכל בועת דיבור כועסת (לקוח עצבני, ערס מקלל). ממלאות מקום עד שיהיו הקלטות קללות בעברית`,
      files: ['mumble1', 'mumble2', 'mumble3', 'mumble4', 'mumble5', 'mumble6', 'mumble7', 'mumble8', 'mumble9'] },
    { he: 'צעקה', where: 'לקוח שנפגע מירייה', files: ['scream1', 'scream2'] },
    { he: 'צחוק', where: `התקף צחוק של שף מסטול (${L('laugh2')} = אישה), המקום הרביעי בפודיום`, files: ['laugh1', 'laugh2'] },
    { he: 'שיעול', where: 'מעשנים ג\'וינט', files: ['cough1', 'cough2', 'cough3'] },
    { he: 'לעיסה', where: 'אוכלים בארוחת הצוות, נשנושים כשמסטולים', files: ['eat'] },
    { he: 'גיהוק', where: 'מסיימים לאכול בארוחת הצוות', files: ['burp'] },
    { he: 'בליעה', where: 'שותים את האספרסו', files: ['gulp'] },
    { he: 'נשימה אחרונה', where: 'שף נורה על ידי לקוח ומת', files: ['deathgasp'] },
    { he: 'המולת קהל (רקע)', where: 'כשיש לקוחות בחוץ, חזק יותר כשיש יותר. עמום בתוך המשאית', files: ['crowd'] },
  ] },
  { id: 'wc', he: 'השירותים', color: '#9ccf3a', sounds: [
    { he: 'בטן מקרקרת', where: 'לקוח מתיישב לעשות קקי', files: ['rumble'] },
    { he: 'מאמץ', where: 'מיד אחרי הקרקור', files: ['strain1', 'strain2'] },
    { he: 'פלוצים', where: 'בזמן קקי בשירותים (בכל פעם בגובה צליל קצת אחר)', files: ['fart', 'fart1', 'fart2', 'fart3', 'fart4', 'fart5'] },
    { he: 'פלוץ ארוך', where: 'לפעמים, בזמן קקי', files: ['fartlong'] },
    { he: 'פלוץ רטוב', where: 'לפעמים, בזמן קקי', files: ['fartwet'] },
    { he: 'פלופ', where: 'הקקי נופל לאסלה', files: ['plop1', 'plop2'] },
    { he: 'זרם פיפי', where: 'לקוח עושה פיפי (חוזר על עצמו כל עוד הוא עושה)', files: ['pee'] },
    { he: 'הורדת מים', where: 'בסוף ביקור בשירותים, אם התא לא מגעיל מדי', files: ['flush'] },
    { he: 'ברז', where: 'לקוח שוטף ידיים', files: ['faucet'] },
    { he: 'דלת השירותים', where: 'לקוח נכנס למבנה השירותים', files: ['door'] },
    { he: 'חריקת דלת', where: 'לפעמים, יחד עם הדלת', files: ['creak'] },
    { he: 'זבובים', where: 'תא שירותים שנהיה מגעיל מדי', files: ['flies'] },
  ] },
  { id: 'beach', he: 'ים, חוף ושחפים', color: '#19b3a3', sounds: [
    { he: 'גלים (רקע)', where: 'כל הזמן, עמום בתוך המשאית', files: ['sea'] },
    { he: 'קריאות שחף', where: 'שחף נוחת, גונב או מגורש, ועוד שחפים אקראיים מעל הים', files: ['gull1', 'gull2', 'gull3', 'gull4', 'gull5'] },
    { he: 'להקת שחפים', where: 'מדי פעם מעל הים', files: ['flock'] },
  ] },
  { id: 'steps', he: 'צעדים', color: '#c9a27a', sounds: [
    { he: 'צעדים על לינוליאום', where: 'בתוך המשאית', files: ['step_lino1', 'step_lino2', 'step_lino3', 'step_lino4'] },
    { he: 'צעדים על אריחים', where: 'בטיילת, במחסן ובשירותים', files: ['step_tile1', 'step_tile2', 'step_tile3', 'step_tile4'] },
    { he: 'צעדים בחול', where: 'על החוף', files: ['step_sand1', 'step_sand2', 'step_sand3', 'step_sand4'] },
    { he: 'צעדים על עץ', where: 'בקרוואן הצוות', files: ['step_wood1', 'step_wood2', 'step_wood3', 'step_wood4'] },
  ] },
  { id: 'fire', he: 'אש, עישון ובטיחות', color: '#f5a623', sounds: [
    { he: 'אש פורצת', where: 'קציצה שרופה שנשארה על הגריל מתלקחת', files: ['ignite'] },
    { he: 'אש בוערת (רקע)', where: 'כל עוד הגריל בוער', files: ['fire'] },
    { he: 'מטף כיבוי', where: 'מכבים את האש', files: ['extinguish'] },
    { he: 'מצית', where: 'מתחילים לעשן סיגריה או ג\'וינט', files: ['lighter'] },
    { he: 'גלאי עשן', where: 'מעשנים בתוך המשאית', files: ['alarm'] },
    { he: 'מתז מהתקרה', where: 'המתז יורה מים על מי שעישן בפנים', files: ['sprinkler'] },
  ] },
  { id: 'guns', he: 'נשקים ומטווח', color: '#ef4444', sounds: [
    { he: 'רובה צלפים', where: 'יורים ברובה (שחפים, ולפעמים לקוחות)', files: ['rifle'] },
    { he: 'דריכה', where: 'אחרי ירייה ברובה, המשאבה של השוטגן, משגר השחפים במטווח', files: ['bolt'] },
    { he: 'אקדח', where: 'לקוח יורה בשף, האקדח והאקדח התופי במטווח', files: ['pistol'] },
    { he: 'שוטגן', where: 'במטווח של ארוחת הצוות', files: ['shotgun'] },
    { he: 'עוזי', where: 'במטווח (לחיצה ארוכה = צרור)', files: ['uzi'] },
    { he: 'פגיעת כדור', where: 'כדור של לקוח פוגע בשף', files: ['bullethit'] },
    { he: 'בקבוק מתנפץ', where: 'במטווח: פוגעים בבקבוק', files: ['glass'] },
    { he: 'פחית', where: 'במטווח: פוגעים בפחית', files: ['tin'] },
    { he: 'קרטון', where: 'במטווח: פוגעים בלקוח מקרטון', files: ['cardboard'] },
    { he: 'פגיעה בעץ', where: 'במטווח: לוח המטרה. גם כשערס בועט בשולחן', files: ['woodhit'] },
    { he: 'חזרה לחיים', where: 'שף שמת חוזר למטבח', files: ['respawn'] },
    { he: 'קליק של נשק', where: 'עוד לא מתנגן במשחק', files: ['click'] },
  ] },
  { id: 'meal', he: 'ארוחת הצוות ומתיחות', color: '#ff7ab6', sounds: [
    { he: 'שריקת זריקה', where: 'זורקים עגבנייה, ביצה או זבל, מגרשים שחף, נפילה לפודיום', files: ['whoosh1', 'whoosh2'] },
    { he: 'פיצוץ עגבנייה או ביצה', where: 'זריקה פוגעת', files: ['splat1', 'splat2'] },
    { he: 'החלקה', where: 'מחליקים על זבל ברצפה', files: ['slip'] },
    { he: 'בעיטה בכדור', where: 'כדורגל בארוחת הצוות', files: ['kick'] },
    { he: 'שריקת שופט', where: 'גול', files: ['whistle'] },
    { he: 'קהל מריע', where: 'גול, והמקום הראשון בפודיום', files: ['cheer'] },
    { he: 'צופר', where: 'הצופר על המשאית, וההגה בקבינה', files: ['horn'] },
    { he: 'ניעור ספריי', where: 'לפני ציור גרפיטי', files: ['shake'] },
    { he: 'ספריי', where: 'מרססים גרפיטי על המשאית', files: ['spraycan'] },
    { he: 'חריקת המשאית', where: 'מנדנדים את המשאית', files: ['truckcreak'] },
    { he: 'דפיקה על הדלפק', where: 'ערס עצבני דופק על הדלפק', files: ['bang'] },
    { he: 'סטירה', where: 'נותנים סטירה לערס', files: ['slap', 'slap2', 'slap3'] },
  ] },
  { id: 'ui', he: 'פרסים ותפריטים', color: '#ffc93c', sounds: [
    { he: 'מטבע', where: 'מקבלים מטבעות (ארוחת הצוות, הפרס בפודיום)', files: ['coin'] },
    { he: 'פנפרה', where: 'עולים רמה, והמקום הראשון בפודיום', files: ['fanfare'] },
    { he: 'הישג', where: 'מקבלים תג, והמקום השני והשלישי בפודיום', files: ['badge'] },
    { he: 'רעש רדיו', where: 'מחליפים שיר ברדיו בקרוואן', files: ['static'] },
  ] },
];
