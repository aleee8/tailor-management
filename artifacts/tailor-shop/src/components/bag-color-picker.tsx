import React, { useState, useEffect } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const BAG_COLORS = [
  "أحمر", "أزرق", "أخضر", "أصفر", "أبيض", "أسود",
  "رمادي", "بنفسجي", "بيج", "بني", "برتقالي", "وردي", "دنون",
];

const CARTON_TAG = "كرتون";
const OTHER_VALUE = "__other__";

// The DB only has one bagColor text field, so "أحمر + كرتون" is stored as a
// single combined string ("أحمر، كرتون") and parsed back apart here.
function parseValue(value: string) {
  const parts = (value || "").split(/[،,]/).map(p => p.trim()).filter(Boolean);
  const hasCarton = parts.includes(CARTON_TAG);
  const color = parts.filter(p => p !== CARTON_TAG).join("، ");
  const isKnown = BAG_COLORS.includes(color);
  return { color, isKnown, hasCarton };
}

function buildValue(color: string, hasCarton: boolean): string {
  const parts = [];
  if (color) parts.push(color);
  if (hasCarton) parts.push(CARTON_TAG);
  return parts.join("، ");
}

export function BagColorField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const initial = parseValue(value);
  const [selectValue, setSelectValue] = useState(initial.isKnown ? initial.color : (initial.color ? OTHER_VALUE : ""));
  const [customColor, setCustomColor] = useState(initial.isKnown ? "" : initial.color);
  const [hasCarton, setHasCarton] = useState(initial.hasCarton);

  // Re-sync when a different order is loaded into the form (e.g. opening the edit dialog)
  useEffect(() => {
    const p = parseValue(value);
    setSelectValue(p.isKnown ? p.color : (p.color ? OTHER_VALUE : ""));
    setCustomColor(p.isKnown ? "" : p.color);
    setHasCarton(p.hasCarton);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="space-y-1.5">
      <Label>لون الكيس</Label>
      <Select
        value={selectValue}
        onValueChange={(v) => {
          setSelectValue(v);
          const color = v === OTHER_VALUE ? customColor : v;
          onChange(buildValue(color, hasCarton));
        }}
      >
        <SelectTrigger>
          <SelectValue placeholder="اختر..." />
        </SelectTrigger>
        <SelectContent>
          {BAG_COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          <SelectItem value={OTHER_VALUE}>لون آخر...</SelectItem>
        </SelectContent>
      </Select>

      {selectValue === OTHER_VALUE && (
        <Input
          value={customColor}
          onChange={e => {
            setCustomColor(e.target.value);
            onChange(buildValue(e.target.value.trim(), hasCarton));
          }}
          placeholder="اكتب اسم اللون"
          className="h-8 text-sm"
          autoFocus
        />
      )}

      <label className="flex items-center gap-2 text-sm cursor-pointer select-none pt-0.5">
        <Checkbox
          checked={hasCarton}
          onCheckedChange={(checked) => {
            const next = checked === true;
            setHasCarton(next);
            const color = selectValue === OTHER_VALUE ? customColor : selectValue;
            onChange(buildValue(color, next));
          }}
        />
        كرتون
      </label>
    </div>
  );
}
