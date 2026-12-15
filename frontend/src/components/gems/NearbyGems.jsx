import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Rail, Section } from '../explore/ui';
import { GemTile } from './GemTile';
import { listGems } from '../../lib/gems';

/* "Hidden gems near X" on destination and state pages: traveller-shared places within ~200 km, or anywhere in the
   same state. Hides itself if the server isn't reachable; shows an invitation to share if there are none. */
export default function NearbyGems({ place, state, title }) {
  const [gems, setGems] = useState(null);
  useEffect(() => {
    let live = true;
    const params = place ? { place: `${place}, ${state}`, state, radius_km: 200, limit: 8 } : { state, limit: 12 };
    listGems(params).then((d) => { if (live) setGems(d ? d.gems : false); });
    return () => { live = false; };
  }, [place, state]);

  if (gems === false || gems === null) return null;
  const share = (
    <Link to="/hidden-gems/share" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-pine-900/15 bg-white px-4 py-2 text-[13px] font-medium text-pine-900 hover:border-pine-900/40">
      <Plus size={14} /> Share one
    </Link>
  );
  return (
    <Section id="hidden-gems" title={title || `Hidden gems near ${place || state}`}
      sub={gems.length ? 'Underrated places travellers shared, with safety checks and local tips' : `No one has shared a hidden gem around ${place || state} yet.`}
      action={share}>
      {gems.length > 0 ? (
        <Rail itemWidth={290}>{gems.map((g) => <GemTile key={g.slug} gem={g} />)}</Rail>
      ) : (
        <Link to="/hidden-gems/share" className="block rounded-[26px] border border-dashed border-pine-900/20 p-8 text-center text-[15px] font-light text-pine-600 hover:border-pine-900/40">
          Know a quiet waterfall, village or viewpoint near {place || state}? Be the first to share it.
        </Link>
      )}
    </Section>
  );
}
