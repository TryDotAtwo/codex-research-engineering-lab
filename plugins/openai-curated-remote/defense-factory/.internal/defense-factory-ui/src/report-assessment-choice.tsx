import { Checkbox } from "@oai/ds/ui/checkbox";
import { FormattedMessage } from "react-intl";

export function ReportAssessmentChoice({
  checked,
  disabled = false,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <FormattedMessage
        id="defenseFactory.reportImport.assessPrivate"
        defaultMessage="Assess eligible findings privately"
        description="Choose private assessment for eligible findings when an authorized repository and commit are available."
      />
    </label>
  );
}
