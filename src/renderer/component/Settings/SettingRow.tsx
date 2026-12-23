import { type JSX, type ReactNode } from 'react';
import { styled } from 'styled-components';
import { space } from '../../theme';
import { RegionDetail } from '../Style/Region';

type Props = {
  label: string;
  /** what the setting changes, when its name does not say it */
  description?: string;
  /** the control, or the value of what cannot be changed */
  children: ReactNode;
};

const Row = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  align-items: center;
  gap: ${space.xl};
`;

const Control = styled.div`
  display: grid;
  justify-items: end;
`;

/** One setting: its name on the left, its control on the right. */
export default function SettingRow({
  label,
  description,
  children,
}: Props): JSX.Element {
  return (
    <Row>
      <div>
        {label}
        {description && <RegionDetail>{description}</RegionDetail>}
      </div>
      <Control>{children}</Control>
    </Row>
  );
}
