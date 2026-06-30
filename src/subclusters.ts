/* License: GNU Affero General Public License v3 or later
   A copy of GNU AGPL v3 should have been included in this software package in LICENSE.txt. */

import {select as d3select} from "d3-selection";
import {Orf} from "./classes/orf.js";
import {Region} from "./classes/region.js";
import {displayTooltip} from "./tooltips.js";
import {cdsSelector, drawOrfBase, locusToFullId, multi_select,
        OrfComponentClasses, OrfDrawOptions } from "./viewer.js";

const CONTAINER_CLASS_SELECTOR = "#duplicate-viewer-container";
const PREFIX = "subclusters-";
const TOOLTIP_IDENTIFIER = "subclusters-tooltip";

interface IDomain {  // from json
    name: string;
    description?: string;
    accession?: string;
    evalue: number;
    bitscore: number;
}

interface IByCDS {  // from json
    cds: string;
    hits: IDomain[];
    tooltip: string;
}

interface IResult {  // from json
    readonly identifier: string;
    readonly cds_results: IByCDS[];
}

export function drawGenes(anchor: string, region: Region, results: IResult[]): void {
    // only when the details tab is first selected
    // otherwise widths will be defaulted and things get ugly
    $(`.body-details-header.${anchor}-subclusters`).off(".firstClick").one("click.firstClick", () => {
        deferredDraw(anchor, region, results);
    });
}

function deferredDraw(anchor: string, region: Region, results: IResult[]): void {
    for (const result of results) {
        const container = d3select(`#${result.identifier}`);
        const width = $(result.identifier).parent().width() || 700;
        container.selectAll("svg").remove();
        container.selectAll("div").remove();
        const chart = container.append("svg")
            .attr("height", "200")
            .attr("width", "100%")
            .attr("viewbox", `-1 0 1375 193`);  // TODO

        chart.append("line")
            .attr("x1", 0)
            .attr("y1", 10)
            .attr("x2", "100%")
            .attr("y2", 10)
            .attr("class", "centerline");

        const data = [];
        for (const orf of region.orfs) {
            data.push(new Orf(orf));
        }
        const highlighted: string[] = [];
        for (const cds of result.cds_results) {
            highlighted.push(cds.cds);
        }

        function showTooltip(element: SVGElement | null, orf: Orf, ev: Event | undefined): void {
            if (!element) {
                return;
            }
            let localResults: IByCDS | null = null;
            for (const r of result.cds_results) {
                if (orf.locusTag === r.cds) {
                    localResults = r;
                    break;
                }
            }
            if (localResults === null) {
                return;
            }
            // check for the tooltip container, creating as necessary
            let tooltip = $(`#${TOOLTIP_IDENTIFIER}`);
            if (tooltip.length !== 1) {
                tooltip.remove();  // in case of multiple
                d3select("body")
                  .append("div")
                  .attr("class", "subclusters-tooltip")
                  .attr("id", TOOLTIP_IDENTIFIER)
                  .text("");
                tooltip = $(`#${TOOLTIP_IDENTIFIER}`);
            }
            tooltip.html(localResults.tooltip);

            const offset = $(element).offset() || {top: 0, left: 0};
            displayTooltip(tooltip, {top: offset.top, left: offset.left});
        }

        const orfs = drawOrfBase(data, chart, region.idx, 1, OrfDrawOptions({
            clickCallback: showTooltip,
            identifierPrefix: PREFIX,
            labelHeight: 0,
            orfHeight: 20,
            topY: 0,
            verticalOffset: 2,
        }));
        // de-emphasise unrelated genes
        const unselected = orfs.filter((orf) => !highlighted.includes(orf.locusTag))
            .classed(OrfComponentClasses.SELECTED_ORF, false);
        unselected.select(`.${OrfComponentClasses.FOREGROUND}`)
            .attr("opacity", "0.2");
        unselected.select(`.${OrfComponentClasses.BORDER}`)
            .remove();
        chart.attr("viewbox", `-1 100 1375 193`); // TODO, so hacky, attempting to refresh
    }
}
