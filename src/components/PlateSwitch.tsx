import { usePlate } from '../theme';
import { OptionList } from './OptionList';

/* the studio plate switch, kept per build-plan phase 0; may move to settings later */
export function PlateSwitch() {
  const [plate, setPlate] = usePlate();
  return (
    <OptionList
      direction="row"
      size="small"
      separator="·"
      options={['light plate', 'dark plate']}
      value={plate === 'dark' ? 'dark plate' : 'light plate'}
      onChange={(v: string) => setPlate(v === 'dark plate' ? 'dark' : 'light')}
      label="plate"
    />
  );
}
