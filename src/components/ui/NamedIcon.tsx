import Icon, { type IconName as BaseIconName } from "./Icon";

export type IconName = BaseIconName | string;

export function NamedIcon({
  name,
  className = "size-5",
}: {
  name: IconName;
  className?: string;
}) {
  return <Icon name={name as any} className={className} />;
}

export default NamedIcon;
