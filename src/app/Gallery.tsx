import { BugFace, Erra, bugColor, type ErraFace, type ErraPose } from './Erra';
import { families } from '../packs/index';

// Every face and pose of Erra on one page, to check that each one reads at a glance without
// any movement. Open the app with #erra at the end of the address.

const FACES: ErraFace[] = ['neutral', 'smirk', 'open', 'worried', 'grin', 'flat'];
const POSES: ErraPose[] = ['idle', 'wave', 'think', 'smug', 'cheer', 'oops', 'surprise', 'point', 'stamp'];

export function Gallery() {
  const bug = families[0].rules[1].id;
  return (
    <main className="content gallery">
      <h1 className="title">Erra</h1>
      <div className="gallery-grid">
        {FACES.map((face) => <figure key={face}><Erra face={face} size={104} /><figcaption>{face}</figcaption></figure>)}
        {POSES.map((pose) => <figure key={pose}><Erra pose={pose} size={104} /><figcaption>{pose}</figcaption></figure>)}
        <figure><Erra pose="smug" tint={bugColor(bug)} size={104} /><figcaption>as a bug</figcaption></figure>
        <figure><Erra face="flat" tint={bugColor(bug)} strength={2 / 3} lostArm size={104} /><figcaption>2 of 3</figcaption></figure>
        <figure><Erra face="worried" tint={bugColor(bug)} strength={1 / 3} lostArm sweat size={104} /><figcaption>1 of 3</figcaption></figure>
        <figure><Erra shape="check" pose="cheer" size={104} /><figcaption>patched</figcaption></figure>
      </div>
      <h2 className="subtitle">Bugs</h2>
      <div className="gallery-grid small">
        {families.flatMap((family) => family.rules).slice(0, 24).map((rule) => <BugFace key={rule.id} id={rule.id} size={40} />)}
      </div>
    </main>
  );
}
