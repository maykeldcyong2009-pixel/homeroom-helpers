/**
 * Word lists for the games.
 * ANSWERS: everyday 5-letter words the hidden word is picked from.
 * Any word in public/games/words5.txt (from the MIT-licensed
 * "an-array-of-english-words" list) is accepted as a guess.
 */
export const ANSWERS = (
  "about above actor acute adapt adult after again agent agree ahead alarm album alert alike alive allow alone along " +
  "among angle angry apple apply arena argue arise array arrow aside asset avoid award aware badge baker basic beach " +
  "beard began begin being below bench berry birth black blade blame blank blast blend bless blind block bloom board " +
  "boost bound brain brand brave bread break brick brief bring broad brown brush build bunch burst cabin cable camel " +
  "candy canoe cargo carry catch cause chain chair chalk charm chart chase cheap check cheer chess chest chief child " +
  "chill civic claim class clean clear click cliff climb clock close cloud coach coast color comet coral count court " +
  "cover craft crane crash cream crisp crowd crown crust curve cycle daily dance dealt delay depth diary dodge doubt " +
  "dough draft drain drama drawn dream dress drift drink drive eager eagle early earth eight elbow elect empty enjoy " +
  "enter entry equal error essay event every exact exist extra fable faint faith false fancy feast fence fever field " +
  "fifty fight final first flame flash fleet float flock flood floor flour fluid focus force forge forth forum found " +
  "frame fresh front frost fruit funny giant given glass globe glory glove grace grade grain grand grant grape graph " +
  "grass great green greet grill group guard guess guest guide habit happy harsh heart heavy hello hobby honey honor " +
  "horse hotel house human humor ideal image index inner input issue ivory jelly jewel joint judge juice knife knock " +
  "label large laser later laugh layer learn least leave lemon level light limit linen liver local logic lucky " +
  "lunar lunch magic major maker maple march match maybe mayor medal metal meter might minor model money month moral " +
  "motor mount mouse mouth movie music nerve never night noble noise north novel nurse ocean offer often olive onion " +
  "orbit order other otter outer owner paint panel paper party pasta patch peace peach pearl pedal penny phase phone " +
  "photo piano piece pilot pizza place plain plane plant plate point polar porch power press price pride prime print " +
  "prize proof proud prove pupil puppy quick quiet quilt quite quote radar radio raise ranch range rapid reach react " +
  "ready relax reply rhyme rider ridge right river roast robin robot rocky round route royal ruler rural salad sauce " +
  "scale scarf scene scope score scout sense serve seven shade shake shape share shark sharp sheep shelf shell shift " +
  "shine shirt shore short shout sight skill skirt sleep slice slide smart smile smoke snack snake solar solid solve " +
  "sound south space spare spark speak speed spell spend spice spoon sport spray squad stack staff stage stair stamp " +
  "stand stars start state steam steel stick still stone storm story stove strap straw study style sugar sunny super " +
  "sweet swift swing table taste teach thank theme thick thing think third three throw thumb tiger title toast today " +
  "token topic torch total touch tower track trade trail train treat trend trial tribe trick truck truly trust truth " +
  "tulip uncle under unity upper upset urban usual valid value vapor video vigor visit vital vivid vocal voice wagon " +
  "watch water whale wheat wheel while white whole world worry write wrote yacht yield young youth zebra"
)
  .split(" ")
  .filter((w) => w.length === 5);
