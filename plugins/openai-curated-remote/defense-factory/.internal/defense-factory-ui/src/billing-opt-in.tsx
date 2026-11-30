import { Check } from "@oai/ds/icons/check";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";
import { Navigate } from "react-router";

import { useCloud } from "./app-context";
import {
  DefenseFactoryRequestError,
  logSecurityEvent,
  securityClient,
} from "./client";
import { ExternalLink } from "./link";
import { RequestState } from "./ui";
import { WorkbenchButton as Button } from "./workbench/controls";

export function useBillingOptIn() {
  const cloud = useCloud();
  const billingAccess = cloud.billingAccess ?? "supported";
  const queryKey = ["billing-opt-in", cloud.accountId, cloud.identity?.userId];
  return {
    queryKey,
    isAvailable: billingAccess === "supported",
    ...useQuery({
      queryKey,
      enabled: billingAccess === "supported" && cloud.access === "allowed",
      queryFn: () =>
        securityClient.request({ operation: "billing_opt_in_get" }),
      staleTime: 30_000,
      refetchInterval: 60_000,
      refetchOnWindowFocus: true,
    }),
  };
}

export function useScanUsage() {
  const cloud = useCloud();
  return useQuery({
    queryKey: ["scan-usage", cloud.accountId, cloud.identity?.userId],
    queryFn: () => securityClient.request({ operation: "usage_get" }),
    enabled:
      cloud.identity != null &&
      cloud.access === "allowed" &&
      (cloud.billingAccess ?? "supported") === "supported",
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function BillingOptIn() {
  const cloud = useCloud();
  const intl = useIntl();
  const query = useBillingOptIn();
  const usage = useScanUsage();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (state: "opted_in" | "opted_out") =>
      securityClient.request({
        operation: "billing_opt_in_update",
        requestBody: { state },
      }),
    onSuccess: async (data) => {
      await queryClient.cancelQueries({
        queryKey: query.queryKey,
        exact: true,
      });
      queryClient.setQueryData(query.queryKey, data);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["scan-usage", cloud.accountId, cloud.identity?.userId],
        }),
        queryClient.invalidateQueries({
          queryKey: [
            "monitoring-metadata",
            cloud.accountId,
            cloud.identity?.userId,
          ],
        }),
      ]);
    },
    onError: async (error) => {
      if (
        !(error instanceof DefenseFactoryRequestError) ||
        (error.status !== 403 && error.status !== 409)
      ) {
        return;
      }

      await queryClient.cancelQueries({
        queryKey: query.queryKey,
        exact: true,
      });
      await queryClient.invalidateQueries({
        queryKey: query.queryKey,
        exact: true,
      });
    },
  });

  const viewed = useRef(false);
  useEffect(() => {
    const consent = query.data;
    if (
      viewed.current ||
      (cloud.billingAccess ?? "supported") !== "supported" ||
      query.isPending ||
      query.error ||
      !consent?.can_update ||
      consent.status === "not_required"
    ) {
      return;
    }
    viewed.current = true;
    logSecurityEvent({
      name: "CodexSecurityBillingOptInViewed",
      data: { consentState: consent.status ?? "unanswered" },
    });
  }, [cloud.billingAccess, query.data, query.error, query.isPending]);

  if ((cloud.billingAccess ?? "supported") !== "supported") {
    return <Navigate replace to="/scans" />;
  }
  if (query.isPending || query.error) {
    return (
      <RequestState error={query.error} retry={() => void query.refetch()} />
    );
  }
  const consent = query.data;
  if (consent.status === "not_required" || !consent.can_update) {
    return <Navigate replace to="/scans" />;
  }
  const graceEndsAt = Date.parse(consent.legacy_grace_ends_at ?? "");
  const expired = Number.isFinite(graceEndsAt) && graceEndsAt <= Date.now();
  const hasSavedChoice = consent.status != null;
  const optedIn = consent.status === "opted_in";
  const deadline = consent.legacy_grace_ends_at ? (
    <FormattedDate
      value={consent.legacy_grace_ends_at}
      year="numeric"
      month="long"
      day="numeric"
      timeZone="America/Los_Angeles"
    />
  ) : (
    <FormattedMessage
      id="defenseFactory.billingOptIn.unknownDeadline"
      defaultMessage="the end of the free period"
      description="Fallback when the billing consent response has no free-period deadline."
    />
  );
  const billingStartsAt = Date.parse(usage.data?.billing_starts_at ?? "");
  const startDate = Number.isFinite(billingStartsAt)
    ? intl.formatDate(billingStartsAt, {
        month: "long",
        day: "numeric",
        timeZone: "America/Los_Angeles",
      })
    : intl.formatMessage({
        id: "defenseFactory.billingOptIn.unknownStartDate",
        defaultMessage: "the billing start date",
        description:
          "Fallback when the configured billing start date is unavailable.",
      });
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-8">
      <h1 className="heading-lg">
        {optedIn ? (
          <FormattedMessage
            id="defenseFactory.billingOptIn.billingEnabledTitle"
            defaultMessage="Your scans will keep running"
            description="Heading on the Security Cloud billing opt-in page and free-period popover confirming the account has opted in to paid continuation of existing scans."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.billingOptIn.enableBillingTitle"
            defaultMessage="Enable billing to keep scans running"
            description="Heading on the Security Cloud billing opt-in page and free-period popover, asking account owners to enable billing to continue existing scans."
          />
        )}
      </h1>
      <p className="text-secondary">
        <BillingValueProposition />
      </p>
      {hasSavedChoice && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-3xl border border-default bg-surface-primary py-4 pl-5 pr-3 text-[14px] leading-5 shadow-sm"
        >
          <Check
            className="size-6 shrink-0 text-secondary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 basis-48">
            <p className="font-medium text-primary">
              <FormattedMessage
                id="defenseFactory.billingOptIn.saved"
                defaultMessage="Preference saved"
                description="Confirmation that the user's billing consent choice was saved."
              />
            </p>
            <p className="text-secondary">
              {optedIn ? (
                <FormattedMessage
                  id="defenseFactory.billingOptIn.acceptedMonitoring"
                  defaultMessage="Billing is enabled for your scans set up before {startDate}. {expired, select, true {These scans will continue at regular token rates.} other {After the free period ends on {date}, these scans will continue at regular token rates.}}"
                  description="Confirmation after opting in to paid continuous monitoring. expired indicates the free period has ended; date is its localized end date. startDate is the scan setup cutoff."
                  values={{
                    expired: String(expired),
                    date: deadline,
                    startDate,
                  }}
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.billingOptIn.declined"
                  defaultMessage="{expired, select, true {These scans will remain paused.} other {These scans will pause when the free period ends.}}"
                  description="Confirmation of the account's saved refusal of paid continuation."
                  values={{ expired: String(expired) }}
                />
              )}
            </p>
          </div>
        </div>
      )}
      <p>
        {optedIn ? (
          <FormattedMessage
            id="defenseFactory.billingOptIn.changeSetting"
            defaultMessage="You can change this setting any time."
            description="Reminder that the saved billing consent can be changed on this page."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.billingOptIn.enableBillingExplanation"
            defaultMessage="Your scans set up before {startDate} {expired, select, true {ran} other {run}} for free until {date}. {expired, select, true {Re-enable them at regular token rates. Otherwise, they’ll stay paused.} other {To keep them running after that date, enable billing below. You will be billed for your usage at regular token rates.}} You can change this setting any time."
            description="Billing opt-in page explanation. startDate is the scan setup cutoff as month/day; date is the free-period deadline with a year. expired selects past-tense wording after the deadline."
            values={{
              startDate,
              expired: String(expired),
              date: deadline,
            }}
          />
        )}
      </p>
      <p className="text-secondary">
        <FormattedMessage
          id="defenseFactory.billingOptIn.newScanRates"
          defaultMessage="Scans set up after {startDate} are billed at regular token rates."
          description="Billing opt-in page note. startDate is the configured scan setup cutoff as month/day; later scans do not receive the free period."
          values={{ startDate }}
        />
      </p>
      {save.error && <RequestState error={save.error} />}
      <div className="flex flex-wrap gap-3">
        <Button
          loading={save.isPending && save.variables === "opted_in"}
          disabled={save.isPending || optedIn}
          onClick={() => save.mutate("opted_in")}
        >
          <FormattedMessage
            id="defenseFactory.billingOptIn.accept"
            defaultMessage="{expired, select, true {Re-enable scans} other {Keep scans running}}"
            description="Explicitly authorize paid continuation of the account's legacy continuous monitoring."
            values={{ expired: String(expired) }}
          />
        </Button>
        <Button
          color="outlineSurface"
          loading={save.isPending && save.variables === "opted_out"}
          disabled={save.isPending || consent.status === "opted_out"}
          onClick={() => save.mutate("opted_out")}
        >
          <FormattedMessage
            id="defenseFactory.billingOptIn.decline"
            defaultMessage="{expired, select, true {{optedIn, select, true {Pause scans} other {Keep scans paused}}} other {Stop after free period}}"
            description="Decline paid continuation, pausing enabled scans if the free period has ended."
            values={{
              expired: String(expired),
              optedIn: String(optedIn),
            }}
          />
        </Button>
      </div>
      <BillingDocsLink />
    </section>
  );
}

export function BillingDocsLink() {
  return (
    <ExternalLink
      href="https://learn.chatgpt.com/docs/security/faq#billing"
      className="text-base text-secondary underline underline-offset-4"
    >
      <FormattedMessage
        id="defenseFactory.billingOptIn.billingDocsLink"
        defaultMessage="Learn about billing and rates"
        description="Link from the Security Cloud billing opt-in page and popover to the public FAQ explaining usage billing and rates."
      />
    </ExternalLink>
  );
}

export function BillingValueProposition() {
  return (
    <FormattedMessage
      id="defenseFactory.billingOptIn.valueProposition"
      defaultMessage="Daybreak helps you continuously monitor your code, find and validate vulnerabilities, and prepare fixes for review."
      description="Value statement on the Security Cloud billing opt-in page and popover explaining what continuous monitoring helps users do. Fixes are prepared for human review."
    />
  );
}
