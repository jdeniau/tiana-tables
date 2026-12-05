import { useSearchParams } from 'react-router-dom';
import ConnectionForm from '../../component/Connection/ConnectionForm';
import { Centered } from '../../component/Style/Region';

export default function Create() {
  const [searchParams] = useSearchParams();

  return (
    <Centered>
      <ConnectionForm group={searchParams.get('group') ?? undefined} />
    </Centered>
  );
}
