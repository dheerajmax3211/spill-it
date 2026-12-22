import type { FormEvent } from "react";
import Link from "next/link";
import { LIMITS, type Look } from "@/contract/api";
import { StepsBar } from "@/ui/components/bars";
import { Button } from "@/ui/components/button";
import { CharacterPicker } from "@/ui/components/character-picker";
import { Dock } from "@/ui/components/dock";
import { Checkbox, Field } from "@/ui/components/field";
import { Screen } from "@/ui/components/screen";
import { Notice } from "@/ui/components/states";
import { useShowProblem } from "@/ui/components/use-show-problem";

export interface CreateGroupValues {
  name: string;
  groupName: string;
  look: Look;
  adult: boolean;
}
export type CreateGroupErrors = Partial<Record<"name" | "groupName" | "adult" | "form", string>>;

export function checkCreateGroup(values: CreateGroupValues): CreateGroupErrors {
  const errors: CreateGroupErrors = {};
  if (!values.name.trim()) errors.name = "Tell your friends who you are.";
  else if (values.name.trim().length > LIMITS.nameMax) errors.name = `Keep it to ${LIMITS.nameMax} characters.`;
  if (!values.groupName.trim()) errors.groupName = "Your group needs a name.";
  else if (values.groupName.trim().length > LIMITS.groupNameMax) errors.groupName = `Keep it to ${LIMITS.groupNameMax} characters.`;
  if (!values.adult) errors.adult = "You need to be 18 or older to play.";
  return errors;
}

export const TermsLine = ({ short }: { short?: boolean }) => (
  <>
    {short ? "I’m 18+ and accept the " : "I’m 18 or older and accept the "}
    <Link href="/terms" target="_blank" className="underline underline-offset-2">
      terms
    </Link>
    {!short && (
      <>
        {" "}
        and{" "}
        <Link href="/privacy" target="_blank" className="underline underline-offset-2">
          privacy notice
        </Link>
      </>
    )}
  </>
);

/** 02. Who's your crew? */
export function CreateGroupScreen({
  values,
  errors,
  busy,
  onChange,
  onSubmit,
}: {
  values: CreateGroupValues;
  errors: CreateGroupErrors;
  busy?: boolean;
  onChange: (values: CreateGroupValues) => void;
  onSubmit: () => void;
}) {
  const { ref: formRef, tried } = useShowProblem(errors);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    tried();
    onSubmit();
  };
  return (
    <Screen>
      <StepsBar step={1} href="/" />
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-1 flex-col px-6 pt-5">
        <h1 className="text-30">Who&rsquo;s your crew?</h1>
        <Field
          className="mt-5"
          label="Your name"
          value={values.name}
          onChange={(e) => onChange({ ...values, name: e.target.value })}
          maxLength={LIMITS.nameMax}
          autoComplete="given-name"
          error={errors.name}
        />
        <Field
          className="mt-3"
          label="Group name"
          value={values.groupName}
          onChange={(e) => onChange({ ...values, groupName: e.target.value })}
          maxLength={LIMITS.groupNameMax}
          autoComplete="off"
          error={errors.groupName}
        />
        <p className="mb-1.5 mt-4 text-13 font-bold text-muted">Your character</p>
        <CharacterPicker value={values.look} onChange={(look) => onChange({ ...values, look })} />
        <div className="mt-6">
          <Checkbox checked={values.adult} onChange={(adult) => onChange({ ...values, adult })} error={errors.adult}>
            <TermsLine />
          </Checkbox>
        </div>
        <Dock className="mt-auto pb-3 pt-6 short:pt-3">
          {errors.form && <Notice>{errors.form}</Notice>}
          <Button data-main type="submit" busy={busy} busyLabel="Setting the stage…">
            Continue
          </Button>
        </Dock>
      </form>
    </Screen>
  );
}
