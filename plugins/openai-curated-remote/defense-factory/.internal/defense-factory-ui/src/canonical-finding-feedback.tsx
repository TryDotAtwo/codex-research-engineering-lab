import { ThumbUp } from "@oai/ds/icons/thumb-up";
import { ThumbDown } from "@oai/ds/icons/thumb-down";
import { type QueryClient, useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { DefenseFactoryRequest } from "./contract";
import { securityClient } from "./client";
import { WorkbenchButton } from "./workbench/controls";

export type ReviewedObservation = { id: string; label: string };

export function useCanonicalFindingFeedback(
  id: string,
  queryClient?: QueryClient,
) {
  const [rating, setRating] = useState<"thumbs_up" | "thumbs_down" | null>(
    null,
  );
  const [text, setText] = useState("");
  const feedback = useMutation(
    {
      mutationFn: (
        body: DefenseFactoryRequest<"canonical_findings_feedback">["requestBody"],
      ) =>
        securityClient.request({
          operation: "canonical_findings_feedback",
          parameters: { path: { finding_id: id } },
          requestBody: body,
        }),
    },
    queryClient,
  );
  return { rating, setRating, text, setText, feedback };
}

export function CanonicalFindingFeedback({
  state,
  reviewedObservation,
  clearObservation,
  compact = false,
}: {
  state: ReturnType<typeof useCanonicalFindingFeedback>;
  reviewedObservation: ReviewedObservation | null;
  clearObservation: () => void;
  compact?: boolean;
}) {
  const intl = useIntl();
  const textId = useId();
  const { rating, setRating, text, setText, feedback } = state;
  return (
    <section
      className={compact ? "df-finding-feedback-compact" : "space-y-3"}
      aria-labelledby="canonical-feedback-heading"
    >
      <h2
        id="canonical-feedback-heading"
        className={compact ? "sr-only" : undefined}
      >
        <FormattedMessage
          id="defenseFactory.canonical.feedback.heading"
          defaultMessage="Give feedback"
          description="Canonical finding feedback heading."
        />
      </h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (rating && !feedback.isPending)
            feedback.mutate({
              thumb_rating: rating,
              feedback_text: text.trim() || null,
              reviewed_observation_id: reviewedObservation?.id ?? null,
            });
        }}
      >
        <fieldset disabled={feedback.isPending} className="space-y-3">
          <legend className="text-sm">
            <FormattedMessage
              id="defenseFactory.canonical.feedback.question"
              defaultMessage="Was this finding useful?"
              description="Prompt for a canonical finding rating."
            />
          </legend>
          <div className="df-finding-feedback-rating flex gap-2">
            {(["thumbs_up", "thumbs_down"] as const).map((value) => (
              <WorkbenchButton
                key={value}
                type="button"
                aria-pressed={rating === value}
                color={
                  compact
                    ? "ghostSecondary"
                    : rating === value
                      ? "primary"
                      : "outlineSurface"
                }
                onClick={() => {
                  setRating(value);
                  feedback.reset();
                }}
              >
                {compact &&
                  (value === "thumbs_up" ? <ThumbUp /> : <ThumbDown />)}
                <span className={compact ? "sr-only" : undefined}>
                  {value === "thumbs_up" ? (
                    <FormattedMessage
                      id="defenseFactory.canonical.feedback.up"
                      defaultMessage="Thumbs up"
                      description="Positive canonical feedback rating."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.canonical.feedback.down"
                      defaultMessage="Thumbs down"
                      description="Negative canonical feedback rating."
                    />
                  )}
                </span>
              </WorkbenchButton>
            ))}
          </div>
          <div
            hidden={compact && !rating && !reviewedObservation && !text}
            className="space-y-3"
          >
            <label htmlFor={textId} className="block text-sm">
              <FormattedMessage
                id="defenseFactory.canonical.feedback.text"
                defaultMessage="Tell us more (optional)"
                description="Optional written canonical finding feedback."
              />
            </label>
            <textarea
              id={textId}
              className="w-full rounded-lg border border-default bg-transparent p-3 text-sm"
              rows={3}
              maxLength={10000}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                feedback.reset();
              }}
            />
            {reviewedObservation && (
              <div className="flex items-center gap-2 text-sm">
                <FormattedMessage
                  id="defenseFactory.canonical.feedback.context"
                  defaultMessage="Reviewed evidence: {source}"
                  description="The optional original observation attached to feedback."
                  values={{ source: reviewedObservation.label }}
                />
                <WorkbenchButton
                  type="button"
                  color="ghostSecondary"
                  onClick={() => {
                    clearObservation();
                    feedback.reset();
                  }}
                >
                  <FormattedMessage
                    id="defenseFactory.canonical.feedback.clearContext"
                    defaultMessage="Clear"
                    description="Remove the optional evidence context from feedback."
                  />
                </WorkbenchButton>
              </div>
            )}
            <WorkbenchButton
              type="submit"
              disabled={!rating || feedback.isPending}
            >
              {feedback.isPending
                ? intl.formatMessage({
                    id: "defenseFactory.canonical.feedback.sending",
                    defaultMessage: "Sending…",
                    description: "Canonical feedback submission in progress.",
                  })
                : intl.formatMessage({
                    id: "defenseFactory.canonical.feedback.send",
                    defaultMessage: "Send feedback",
                    description: "Submit canonical finding feedback.",
                  })}
            </WorkbenchButton>
          </div>
        </fieldset>
        {feedback.isError && (
          <p role="alert" className="mt-3 text-sm">
            <FormattedMessage
              id="defenseFactory.canonical.feedback.error"
              defaultMessage="Feedback could not be sent. Your text is still here; try again."
              description="Canonical feedback failure with retry preserving the input."
            />
          </p>
        )}
        {feedback.isSuccess &&
          feedback.variables.reviewed_observation_id ===
            (reviewedObservation?.id ?? null) &&
          feedback.variables.feedback_text === (text.trim() || null) &&
          feedback.variables.thumb_rating === rating && (
            <p role="status" className="mt-3 text-sm text-secondary">
              <FormattedMessage
                id="defenseFactory.canonical.feedback.success"
                defaultMessage="Thanks for your feedback."
                description="Canonical feedback submission succeeded."
              />
            </p>
          )}
      </form>
    </section>
  );
}
