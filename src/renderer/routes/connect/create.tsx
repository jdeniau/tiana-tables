import { useLocation, useSearchParams } from 'react-router-dom';
import ConnectionForm from '../../component/Connection/ConnectionForm';
import type { PastedUrlState } from '../../component/Connection/PastedUrlCard';
import { parseConnectionUrl } from '../../component/Connection/connectionUrl';
import { Centered } from '../../component/Style/Region';

export default function Create() {
  const [searchParams] = useSearchParams();
  const state: Partial<PastedUrlState> | null = useLocation().state;

  return (
    <Centered>
      <ConnectionForm
        group={searchParams.get('group') ?? undefined}
        url={(state?.url && parseConnectionUrl(state.url)) || undefined}
      />
    </Centered>
  );
}
