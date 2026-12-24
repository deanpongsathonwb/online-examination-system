import { ICON_REGISTRY, type IconId } from '../../constants/icons';

interface AppIconProps {
  name: IconId;
  className?: string;
  'aria-hidden'?: boolean;
}

export function AppIcon({ name, className = 'w-4 h-4', 'aria-hidden': ariaHidden = true }: AppIconProps) {
  const IconComponent = ICON_REGISTRY[name];
  return <IconComponent className={className} aria-hidden={ariaHidden} />;
}
