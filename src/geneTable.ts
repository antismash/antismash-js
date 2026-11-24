/* License: GNU Affero General Public License v3 or later
   A copy of GNU AGPL v3 should have been included in this software package in LICENSE.txt. */

import {IOrf, IRegion} from "./classes/pythonStructures.js";
import {copyToClipboard} from "./clipboard.js";
import {clearSelectedOrfs, locusSelectionHandler, resetZoom, selectOrfsByLoci, zoom_to_selection} from "./viewer.js";
import {replaceWildcards, replaceWildcardsInText} from "./wildcards.js";

interface IGeneFunction {
    description: string;
    function: string;
    tool: string;
}

interface ITableGene {
    functions: IGeneFunction[];
}

export interface IOrfMapping {
    [key: string]: ITableGene;
}

interface ITableData {
    blast_template: string;
    selected_template: string;
    orfs: IOrfMapping;
}

interface IMatchReasons {
    columns: string[];
    functions: string[];
}

const CLASS_PREFIX = "gt";

export function clearFilter(): void {
    $(`input.${CLASS_PREFIX}-search`).val("").trigger("input");
    clearSelectedOrfs();
}

export function getFilter(): string {
    const value = $(`input.${CLASS_PREFIX}-search`).val();
    return value ? value.toString() : "";
}

export function setFilter(value: string): void {
    $(`input.${CLASS_PREFIX}-search`).val(value).trigger("input");
}

/**
 * Gets genes matching the query along with the details of the match(es).
 *
 * @param query - the query
 * @param genes - the genes to check
 * @param extraData - any additional data to check for each gene
 * @returns a mapping of gene name to match reasons, containing only those genes
 *          genes that have a match for the query
 */
function getMatches(query: RegExp, genes: IOrf[], extraData: IOrfMapping,
                    ): Map<string, IMatchReasons> {
    const rowReasons = new Map<string, IMatchReasons>();
    for (const orf of genes) {
        const locus = orf.locus_tag;
        const reasons: IMatchReasons = {
            columns: [],
            functions: [],
        };
        // do any of the search cells contain a match?
        if (query.test(locus.replace(/_split$/gi, ""))) {
            reasons.columns.push("name");
        }
        if (query.test(orf.product)) {
            reasons.columns.push("product");
        }
        if (query.test(orf.type)) {
            reasons.columns.push("function");
        }
        // does any of the metadata contain a match?
        const data: ITableGene = extraData[locus];
        if (!data) {
            if (reasons.columns.length > 0 || reasons.functions.length > 0) {
                rowReasons.set(locus, reasons);
            }
            continue;
        }
        for (const geneFunction of data.functions) {
            let match: string = "";
            if (query.test(geneFunction.tool)) {
                match = `${geneFunction.tool}: ${geneFunction.tool}`;
            }
            if (query.test(geneFunction.function)) {
                match = `${geneFunction.tool}: ${geneFunction.function}`;
            }
            if (query.test(geneFunction.description)) {
                match = `${geneFunction.tool}: ${geneFunction.description}`;
            }
            if (!match || reasons.functions.indexOf(match) !== -1) {
                continue;
            }
            reasons.functions.push(match);
        }
        if (reasons.columns.length > 0 || reasons.functions.length > 0) {
            rowReasons.set(locus, reasons);
        }
    }
    return rowReasons;
}

/**
 * Finds and shows all rows in the table that match the given query
 *
 * @param query - the query string as regex
 * @param table - the table element in which to search in and modify visibility of rows
 * @param genes - the genes within the table to search
 * @param extraData - additional data for each row in the table
 * @returns A boolean indicating if any matching genes were found.
 */
function searchTable(query: RegExp, table: HTMLTableElement, genes: IOrf[], extraData: IOrfMapping): boolean {
    let rowCounter = 0;
    const loci: string[] = [];
    let anyHits = false;
    const matchingRowReasons = getMatches(query, genes, extraData);
    for (const row of table.getElementsByTagName("tbody")[0].querySelectorAll("tr")) {
        const locus = row.getAttribute("data-locus");
        // the locus/name is critical, if it's missing just hide it and skip it
        if (!locus) {
            row.style.display = "none";
            continue;
        }
        const matchReasons = matchingRowReasons.get(locus);

        // skip display info if there weren't any hits
        if (!matchReasons) {
            row.style.display = "none";
            continue;
        }
        // set up the row/results now that there has to be a hit
        for (const cell of row.querySelectorAll("td.search-cell")) {
            for (const columnName of matchReasons.columns) {
                if (cell.getAttribute("data-type") === columnName) {
                    cell.classList.add(`${CLASS_PREFIX}-matching-cell`);
                }
            }
        }
        anyHits = true;
        loci.push(locus);
        const hitChunks = [];
        if (matchReasons.columns.length > 0) {
            hitChunks.push("Indicated columns<br>");
        }
        if (matchReasons.functions.length > 0) {
            hitChunks.push(`Gene functions:<ul><li>${matchReasons.functions.join("</li><li>")}</li></ul>`);
        }
        showRow(row, ++rowCounter, hitChunks.join(""));
    }

    if (loci.length > 0) {
        clearSelectedOrfs();
        selectOrfsByLoci(loci);
    } else {
        clearSelectedOrfs();
    }
    return loci.length > 0;
}

/**
 * Shows a particular row from the table, including adding in the description of
 * why the particular row is shown.
 *
 * @param row - the particular row to show
 * @param index - the index of the row for the purposes of visual striping (shown rows only)
 * @param matchText - the text to include for matches
 */
function showRow(row: HTMLElement, index: number, matchText: string) {
    if (!matchText) {
        for (const cell of row.querySelectorAll(`.${CLASS_PREFIX}-matching-cell`)) {
            cell.classList.remove(`.${CLASS_PREFIX}-matching-cell`);
        }
    }
    if (index % 2 === 1) {
        row.classList.remove("row-even");
        row.classList.add("row-odd");
    } else {
        row.classList.remove("row-odd");
        row.classList.add("row-even");
    }
    // all striped rows are visible, otherwise things get messy
    row.style.display = "";
    const matchInfoCell = row.querySelectorAll(`td.${CLASS_PREFIX}-cell-match`)[0] as HTMLTableDataCellElement;
    if (!matchInfoCell) {
        return;
    }

    if (matchText.length > 0) {
        matchInfoCell.style.display = matchText.length > 0 ? "" : "none";
        matchInfoCell.innerHTML = matchText;
    }
}

/**
 * Sets up event handlers for the table zoom toggle(s) to ensure they stay
 * synced and update the view as necessary.
 *
 * @param localToggle - the currently displayed region's toggle element
 * @param allToggles - all regions toggle elements
 */
function setupZoomHandler(localToggle: JQuery<HTMLElement>, allToggles: JQuery<HTMLElement>) {
    // remove event handlers for all toggles
    allToggles.off("change");
    // then (re-)enable the handler for the local toggle
    localToggle.on("change", () => {
        const zoomEnabled = localToggle.prop("checked");
        // apply the change to all other regions
        allToggles.not(localToggle).prop("checked", zoomEnabled);

        // then adjust zoom as appropriate
        if (zoomEnabled) {
            zoom_to_selection();
        } else {
            resetZoom();
        }
    });
}

/**
 * Fills the given table with a row for each ORF in the region.
 *
 * @param tableSelector - the selector to use for getting the entire table from the DOM
 * @param orfs - the genes to show within the table
 * @param data - the gene table JSON object generated by antiSMASH for this region
 */
function fillTable(tableSelector: string, genes: IOrf[], data: ITableData) {
    const body = $(`${tableSelector} tbody`);
    // if it's already got children, stop
    if ($(body).children().length > 0) {
        return;
    }
    let rowNumber = 1;
    for (const orf of genes.sort((a, b) => a.start - b.start)) {
        const blastLink = replaceWildcardsInText(data.blast_template, orf);
        const selectedMarker = replaceWildcardsInText(data.selected_template, orf);
        let realName = orf.locus_tag;
        if (orf.group !== undefined) {
            realName = realName.replace(/_split$/gi, "");
        }
        const cells = [
            `<td class="serif search-cell" data-type="name">${selectedMarker}${realName}</td>`,
            `<td class="search-cell" data-type="product">${orf.product}</td>`,
            `<td class="gt-cell-numeric">${orf.dna.length}</td>`,
            `<td class="gt-cell-numeric">${orf.translation.length}</td>`,
            `<td class="search-cell" data-type="function"><span class="colour-square legend-type-${orf.type}"></span>${orf.type}</td>`,
            `<td class="seq-copy seq-copy-nt gt-cell-interactable" data-locus="${orf.locus_tag}"><span class="button-like">Copy</span></td>`,
            `<td class="seq-copy seq-copy-aa gt-cell-interactable" data-locus="${orf.locus_tag}"><span class="button-like">Copy</span></td>`,
            `<td class="gt-cell-link gt-cell-interactable">${blastLink}</td>`,
            `<td class="gt-column-match gt-cell-match" style="display:none"></td>`,
        ];

        body.append(`<tr id="gt-row-${orf.locus_tag}" class="gt-row row-${rowNumber % 2 ? "odd" : "even"}" data-locus="${orf.locus_tag}">${cells.join("")}</tr>`);
        rowNumber++;
    }
}

/**
 * Checks if any of the genes provided have a match for the query.
 * @param query - the query
 * @param genes - the genes to check
 * @param data - any additional data to check for each gene
 * @returns true if any gene matches
 */
export function doGenesMatchRegion(query: RegExp, genes: IOrf[], data?: IOrfMapping): boolean {
    if (!query) {
        return true;
    }
    if (!data) {
        for (const gene of genes) {
            if (query.test(gene.locus_tag)
                || query.test(gene.product)
                || query.test(gene.description)
                ) {
                return true;
            }
        }
        return false;
    }
    const matches = getMatches(query, genes, data);
    return matches.size > 0;
}

/**
 * Gets the table element for the given region
 *
 * @param region - the region for which to fetch the element
 * @returns the table element
 */
function getTableForRegion(region: IRegion): HTMLTableElement {
    const table: JQuery<HTMLTableElement> = $(`#${CLASS_PREFIX}-${region.anchor}`);
    return table[0];
}

/**
 * Sets up all relevant handlers and state for a gene table. This is expected to
 * be called on region change.
 *
 * @param region - the generic data for the region
 * @param data - the gene table JSON object generated by antiSMASH for this region
 * @param initialSearch - a search string to filter by as soon as the table is drawn
 */
export function initGeneTableHandler(region: IRegion, data: ITableData, initialSearch?: string): void {
    if (!initialSearch) {
        initialSearch = "";
    }
    const containerID = `#${CLASS_PREFIX}-container-${region.anchor}`;
    const tableID = `#${CLASS_PREFIX}-${region.anchor}`;
    const container: JQuery<HTMLElement> = $(containerID);
    const scrollContainer = container.find(`.${CLASS_PREFIX}-scroll-container`);
    const table: JQuery<HTMLTableElement> = $(tableID);
    const tableHeader: JQuery<HTMLTableElement> = table.find("thead");
    const noHitsLine = container.find(`.${CLASS_PREFIX}-no-hits`);

    const zoomToggle: JQuery<HTMLElement> = $(`#${CLASS_PREFIX}-${region.anchor}-toggle`);
    if (initialSearch !== "") {
        zoomToggle.prop("checked", false);
    }
    setupZoomHandler(zoomToggle, $(`.${CLASS_PREFIX}-zoom-toggle`) );

    if (table.length === 0) {
        return;
    }

    fillTable(tableID, region.orfs, data);

    // handlers for when the CDS selected markers are in use
    let watchMutations = true;
    const mutationObserver = new MutationObserver((mutations, observer) => {
        if (!watchMutations || scrollContainer.length === 0) {
            return;
        }
        const row = $(table.find(".cds-selected-marker.active").first().closest("tr"));
        if (!row.length) {
            return;
        }
        // before getting the positions of a row, reset the position to the top to make the calculations easier
        scrollContainer.scrollTop(0);
        // then get the absolute positions within the container
        const rowPosition = row.position();
        const headerPosition = tableHeader.position();
        const headerHeight = tableHeader.height();
        // if everything exists, then scroll to the position that shows the selected row
        // at the top of the table, or as high as it can be for those rows at the bottom
        if (rowPosition && headerPosition && headerHeight) {
            // animate the scroll slightly to make it more obvious
            scrollContainer.animate({scrollTop: rowPosition.top - headerPosition.top - headerHeight}, "250");
        }
    });
    table.find(".cds-selected-marker").each(function() {
        mutationObserver.observe(this, {
            attributeFilter: ["class"],
            attributes: true,
        });
    });

    // search/filter handler
    const search = $(`${tableID}-search`);
    // handler for every time whenever user updates the text
    search.off(`input.${CLASS_PREFIX}-search`).on("input", function(this: HTMLElement, event: JQuery.Event) {
        event.stopPropagation();  // don't let hotkeys like 'reset' wreck the results
        if (!(this instanceof HTMLInputElement)) {
            return;
        }
        const searchString = this.value;
        $(`.${CLASS_PREFIX}-matching-cell`).removeClass(`${CLASS_PREFIX}-matching-cell`);
        const matchColumn = table.find(`.${CLASS_PREFIX}-column-match`);
        // no query? show all the rows
        if (searchString.length === 0) {
            let index = 1;
            // remove any match markers
            // then show everything
            table.show();
            table.find(`.${CLASS_PREFIX}-row`).each(function(this: HTMLElement) {
                showRow(this, index++, "");
            });
            // but hide the match column
            table.find(`.${CLASS_PREFIX}-column-match`).hide();
            // and ensure the "no hits" row isn't visible
            noHitsLine.hide();
            if (zoomToggle.prop("checked")) {
                resetZoom();
            }
        } else {
            if (!searchTable(new RegExp(searchString, "i"), table[0], region.orfs, data.orfs)) {
                matchColumn.hide();
                table.hide();
                noHitsLine.show();
            } else {
                matchColumn.show();
                table.show();
                noHitsLine.hide();
            }
            if (zoomToggle.prop("checked")) {
                zoom_to_selection();
            }
        }
    })
    // also prevent hotkeys triggering via keyup events while typing in the search field
    .off("keyup").on("keyup", (event: JQuery.Event) => event.stopPropagation());

    // ensure current state is respected on soft refresh
    if (search[0] instanceof HTMLInputElement) {
        if (initialSearch !== "") {
            search[0].value = initialSearch;
        }
        if (search[0].value.length > 0) {
            search.trigger("input");
        }
    }

    // row click handler to highlight genes
    $(`${tableID} tbody tr`).off("click").on("click", function(this: HTMLElement, event: JQuery.Event) {
        // if the particular cell is, itself, iteractable, don't also use it as a selector
        const clicked = $(event.target).closest("td");
        if (clicked.hasClass(`${CLASS_PREFIX}-cell-interactable`)) {
            return;
        }
        // disable the mutation observer, since moving the thing someone is clicking on is awful
        watchMutations = false;
        // do the changes which would trigger the observer
        locusSelectionHandler.call(this, event);
        if (zoomToggle.prop("checked")) {
            zoom_to_selection();
        }
        // then turn the observer back on, but only after it's had a chance to trigger
        setTimeout(() => {
            watchMutations = true;
        }, 50);
    });

    // sequence clipboard copy handlers
    const copiers = $(tableID).find(".seq-copy");
    // set the relevant sequence data
    copiers.each(function(this: HTMLElement) {
        const locus = this.getAttribute("data-locus");
        if (locus === undefined) {
            return;
        }
        const orf = region.orfs.filter((orfData) => orfData.locus_tag === locus)[0];
        if (this.classList.contains("seq-copy-aa")) {
            this.setAttribute("data-seq", orf.translation);
        } else if (this.classList.contains("seq-copy-nt")) {
            this.setAttribute("data-seq", orf.dna);
        }
    });
    // set the handler now that the data is present
    copiers.on("click", copyToClipboard);

    // update anything using ORF data wildcards
    replaceWildcards(table[0], region);
}
