import { Fragment } from "react";
import { useGridKeys } from "@/components/charts/use-grid-keys";
import { Toggle } from "@/components/form-view/form-toolbar";
import { TabHeading } from "@/components/subject/tab-heading";
import { GroupRow, MissingCell, NoneRow, RowName, VisitTable } from "@/components/subject/visit-table";
import { CRITERIA, CRITERION_GROUPS, type CriterionGroup } from "@/lib/psychs/catalog";
import { COLUMN, type PsychsColumn } from "./column";
import { CriterionCell } from "./criterion";

const GROUPS = Object.keys(CRITERION_GROUPS) as CriterionGroup[];

/** The overall criteria (AC) behind the status, by visit. */
export function CriteriaTable({ visits, all, onAll }: { visits: PsychsColumn[]; all: boolean; onAll: (all: boolean) => void }) {
  const isMet = (i: number) => visits.some((v) => v.result?.criteria[i].state === "met");
  const rows = CRITERIA.map((info, i) => ({ info, i })).filter(({ i }) => all || isMet(i));
  const nHidden = CRITERIA.filter((_, i) => !isMet(i)).length;
  const { table, move, cellProps } = useGridKeys(rows.length, visits.length);

  return (
    <section className="space-y-2">
      <TabHeading title="Criteria" text="Syndromes and groups behind the status, as the form works them out.">
        {nHidden > 0 && <Toggle label={`Show all criteria (${nHidden} never met)`} checked={all} onChange={onAll} />}
      </TabHeading>
      <VisitTable
        visits={visits}
        label="Criteria met"
        {...COLUMN}
        ref={table}
        role="grid"
        aria-label="Criteria by visit"
        onKeyDown={move}
      >
        {rows.length === 0 && <NoneRow visits={visits}>No criteria are met at any visit.</NoneRow>}
        {GROUPS.map((group) => {
          const inGroup = rows.filter((r) => r.info.group === group);
          return (
            inGroup.length > 0 && (
              <Fragment key={group}>
                <GroupRow label={CRITERION_GROUPS[group]} visits={visits} />
                {inGroup.map(({ info, i }) => (
                  <tr key={info.key}>
                    <RowName label={info.label} open={false} compact hint={`${info.text}.`} />
                    {visits.map((v, column) => {
                      const cell = cellProps(
                        rows.findIndex((r) => r.i === i),
                        column,
                      );
                      const criterion = v.result?.criteria[i];
                      return criterion ? (
                        <CriterionCell
                          key={v.event}
                          title={info.label}
                          text={info.text}
                          criterion={criterion}
                          isPsychosis={info.key === "psychosis"}
                          hasPhases={info.symptomFields !== null}
                          symptoms={criterion.symptoms}
                          event={v.event}
                          href={v.criteriaHref}
                          cell={cell}
                        />
                      ) : (
                        <MissingCell key={v.event} what="PSYCHS" {...cell} />
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            )
          );
        })}
      </VisitTable>
    </section>
  );
}
