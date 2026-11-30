import { Button } from "@oai/ds/ui/button";
import { Menu } from "@oai/ds/ui/menu";
import { WorkbenchIcon } from "./icons";
import { workbenchStyles } from "./styles";

// Shared composition of the design-system radio menu used by Platform Usage.
export function WorkbenchRadioSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const selected = options.find((option) => option.value === value);
  const unavailable = disabled || options.length === 0;
  return (
    <Menu>
      <Menu.Trigger disabled={unavailable}>
        <Button
          color="secondary"
          variant="outline"
          size="md"
          pill={false}
          disabled={unavailable}
          className={workbenchStyles.selectControl}
          aria-label={selected ? `${label} ${selected.label}` : label}
        >
          <span className="truncate">{selected?.label ?? label}</span>
          <WorkbenchIcon name="chevronDown" />
        </Button>
      </Menu.Trigger>
      <Menu.Content align="start" minWidth={200} maxHeight={320}>
        <Menu.RadioGroup<T>
          value={value}
          onChange={(next) => {
            if (next !== value) onChange(next);
          }}
        >
          {options.map((option) => (
            <Menu.RadioItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              indicatorVariant="radio"
            >
              {option.label}
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
      </Menu.Content>
    </Menu>
  );
}
