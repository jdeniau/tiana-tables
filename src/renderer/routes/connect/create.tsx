import { useLocation, useSearchParams } from 'react-router-dom';
import { DatabaseEngine } from '../../../sql/engine';
import ConnectionForm from '../../component/Connection/ConnectionForm';
import type { PastedUrlState } from '../../component/Connection/PastedUrlCard';
import { parseConnectionUrl } from '../../component/Connection/connectionUrl';
import { Centered } from '../../component/Style/Region';

function isEngine(value: string | null): value is DatabaseEngine {
  return Object.values<string | null>(DatabaseEngine).includes(value);
}

export default function Create() {
  const [searchParams] = useSearchParams();
  const engine = searchParams.get('engine');
  const state: Partial<PastedUrlState> | null = useLocation().state;

  return (
    <Centered>
      <ConnectionForm
        group={searchParams.get('group') ?? undefined}
        engine={isEngine(engine) ? engine : undefined}
        url={(state?.url && parseConnectionUrl(state.url)) || undefined}
      />
    </Centered>
  );
}
