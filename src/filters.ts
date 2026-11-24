/* License: GNU Affero General Public License v3 or later
   A copy of GNU AGPL v3 should have been included in this software package in LICENSE.txt. */

import {IRegion} from "./classes/pythonStructures.js";
import {addDraggingHandler} from "./genericHandlers.js";
import {clearFilter as clearTableFilter, doGenesMatchRegion,
        getFilter as getTableFilter, IOrfMapping, setFilter as setTableFilter,
        } from "./geneTable.js";

interface ISelectors {
    readonly panelHideButton: string;
    readonly productTopLevel: string;
    readonly productTopLevelPrefix: string;
    readonly productBlockPrefix: string;
    readonly productSubtype: string;
    readonly productSubtypeContainer: string;
    readonly hideTargets: string;
    readonly activeFilterContainer: string;
    activeFilter: string;
    readonly singleFilterRemoveButton: string;
    readonly activeGeneFilter: string;
    readonly productAttribute: string;
    readonly resetButtons: string;
    readonly panel: string;
    readonly geneFilterInput: string;
    readonly panelToggle: string;
}

const SelectorDefaults: ISelectors = {
    activeFilter: "filter-alert",
    activeFilterContainer: "#product-filter",
    activeGeneFilter: "#gene-filter",
    geneFilterInput: "#filter-gene-text",
    hideTargets: "#%ANCHOR%-row, #minimap-region-%ANCHOR%, #regbutton-%ANCHOR%",
    panel: "#type-filter",
    panelHideButton: "#filter-type-hide-button",
    panelToggle: "#filter-toggle",
    productAttribute: "data-cat",
    productBlockPrefix: "#filter-block",
    productSubtype: ".filter-line",
    productSubtypeContainer: ".filter-block",
    productTopLevel: ".filter-category",
    productTopLevelPrefix: "#filter-cat",
    resetButtons: "#filter-type-clear-button, #filter-clear-all",
    singleFilterRemoveButton: ".clear-marker",
};

interface IConfig {
    readonly clearMarkerContent: string;
    selectors: ISelectors;
}

const ConfigDefaults: IConfig = {
    clearMarkerContent: '<div class="clear-marker"></div>',
    selectors: SelectorDefaults,
};

export class Filters {
    private selectors: ISelectors;
    private config: IConfig;
    private hiddenElements: JQuery<HTMLElement>;
    private activeFilterElements: Map<string, JQuery<HTMLElement>>;
    private readonly regions: IRegion[];
    private readonly geneTableData: Map<string, IOrfMapping>;
    private textEntryTimeout: number;

    constructor(regions: IRegion[], config: Partial<IConfig>,
                geneTableData?: Map<string, IOrfMapping>, textEntryTimeout: number = 100,
            ) {
        if (!geneTableData) {
            geneTableData = new Map<string, IOrfMapping>();
        }
        this.regions = regions;
        // spreading recursively is a little awkward, so fill in selector gaps
        // prior to the outer config spread
        config.selectors = { ...SelectorDefaults, ...config.selectors };
        this.config = { ...ConfigDefaults, ...config };
        this.selectors = this.config.selectors;
        this.hiddenElements = $();
        this.activeFilterElements = new Map();
        this.geneTableData = geneTableData;
        this.textEntryTimeout = textEntryTimeout;
        this.addHandlers();
    }

    /**
     * Activates the filter for a category, building the sub-menu for products
     * within the category.
     * @param name - the name of the category
     * @param block - the element in which to build the sub-menu
     */
    public activateCategory(name: string, block: JQuery<HTMLElement>): void {
        if (!this.activeFilterElements.has(name)) {
            const newAlert = $(`<div class="${this.selectors.activeFilter}" data-tag="${name}">`);
            newAlert.appendTo(this.selectors.activeFilterContainer);
            const filterClass = this.selectors.singleFilterRemoveButton;
            newAlert.append(`<span class="type">${name}</span>${this.config.clearMarkerContent}`)
            .on("click", (event: JQuery.Event) => {
                this.deactivateCategory(name);
                $(event.currentTarget).parent().remove();
            });
            this.activeFilterElements.set(name, newAlert);
        }
        this.applyFilter();
        block.show();
    }

    /**
     *  Deactivates the filter for a product category, removing the product sub-menu
     *
     *  @param name - the category name
     */
    public deactivateCategory(name: string): void {
        const alertElement = this.activeFilterElements.get(name);
        if (alertElement) {
            alertElement.remove();
            this.activeFilterElements.delete(name);
        }
        const containerSelector = this.selectors.productSubtypeContainer;
        const block = $(`${containerSelector}[${this.selectors.productAttribute}=${name}]`);
        $(`#${this.selectors.activeFilter}-${name}`).remove();
        $(`${this.selectors.productTopLevelPrefix}-${name}`).find("input")
            .prop("checked", false)
            .prop("indeterminate", false);
        block.hide();
        block.find("input").prop("checked", false);
        this.applyFilter();
    }

    /**
     * Returns true if a region has any matches a gene query
     *
     * @param region - the region to check
     * @param query - the query to use
     * @returns true if the region matches
     */
    public doesRegionMatchGene(region: IRegion, query: string): boolean {
        if (query === null || query === "") {
            return true;
        }
        const regex = new RegExp(query, "i");
        return doGenesMatchRegion(regex, region.orfs, this.geneTableData.get(region.anchor));
    }

    /**
     * Handles the status changes of a category block based on child product
     * selection status.
     *
     * @param element - the category block element
     */
    public filterSubCategoryHandler(element: JQuery<HTMLElement>): void {
        // if any of the subtypes remain checked, the category box must remain indeterminate
        const category = element.closest(this.selectors.productSubtypeContainer)
            .attr(this.selectors.productAttribute);
        const anySubtypes = $(`${this.selectors.productBlockPrefix}-${category}`)
            .find("input").is(":checked");
        const categoryBox = $(`${this.selectors.productTopLevelPrefix}-${category}`)
            .children("input");
        // explicitly set to true, because we can't uncheck if the last subtype
        // is deselected, as the general case still applies
        if (anySubtypes) {
            categoryBox.prop("checked", true);
        }
        categoryBox.prop("indeterminate", anySubtypes);
        this.applyFilter();
    }

    /**
     *  Returns the current gene filter text
     */
    public getGeneQuery(): string {
        const input = $(`input${this.selectors.geneFilterInput}`);
        if (!input) {
            return "";
        }
        const value = input.val();
        if (!value) {
            return "";
        }
        return value.toString();
    }

    /**
     * Removes all active filters
     */
    public reset(): void {
        $(this.selectors.activeFilterContainer).hide();
        this.clearGeneFilter();
        clearTableFilter();
        this.hiddenElements.show();
        $(this.selectors.productTopLevel).find("input").prop("checked", false);
        $(this.selectors.productTopLevel).find("input").prop("indeterminate", false);
        this.activeFilterElements.forEach((val: JQuery<HTMLElement>, key: string, map) => {
            this.deactivateCategory(key);
            val.remove();
        });
    }

    private addHandlers() {
        this.reset();
        $(this.selectors.resetButtons).off("click").click((event: JQuery.Event) => this.reset());

        let geneTimeout: ReturnType<typeof setTimeout> | null = null;
        const geneTextInput: JQuery<HTMLInputElement> = $(`input${this.selectors.geneFilterInput}`);
        const genePillContent = $(this.selectors.activeGeneFilter).find("span");
        geneTextInput.off("keyup").on("keyup", (event: JQuery.Event) => {
            // disable hotkeys from triggering during input
            event.stopPropagation();
            // update the timeout if it's present
            if (geneTimeout !== null) {
                clearTimeout(geneTimeout);
            }
            const query = this.getGeneQuery();
            if (!query) {
                this.clearGeneFilter();
                return;
            }
            genePillContent.text(query);
            if (query.startsWith(query)) {
                setTableFilter(query);
            }
            geneTimeout = setTimeout(() => {
                this.filterByGene();
            }, this.textEntryTimeout);
        });

        // since there's only ever one, ensure the gene text pill has a clear button
        if (genePillContent.siblings(this.selectors.singleFilterRemoveButton).length === 0) {
            genePillContent.parent().append(this.config.clearMarkerContent);
        }

        const filterPanel = $(this.selectors.panel);
        if (filterPanel.length > 0) {
            filterPanel.find(this.selectors.singleFilterRemoveButton).off("click")
            .click((event: JQuery.Event) => {
                event.stopPropagation();
                filterPanel.toggle();
            });
            $(this.selectors.panelToggle).off("click").click((event: JQuery.Event) => {
                filterPanel.toggle();
                if (filterPanel.is(":visible")) {
                    $(this.selectors.geneFilterInput)[0].focus();
                }
            });
            $(this.selectors.panelHideButton).off("click").click((event: JQuery.Event) => {
                filterPanel.hide();
            });
            addDraggingHandler(filterPanel[0]);
        }

        $(this.selectors.productTopLevel).off("click").click((event: JQuery.Event) => {
            const element = $(event.currentTarget);
            const tag = element.attr(this.selectors.productAttribute);
            if (!tag) {
                return;
            }
            const block = $(`${this.selectors.productBlockPrefix}-${tag}`);
            // if newly unchecked, deactivate/hide the filter and all subtypes
            if (!element.children("input").prop("checked")) {
                this.deactivateCategory(tag);
            } else {
                this.activateCategory(tag, block);
            }
        });
        $(this.selectors.productSubtype).off("click").click((event: JQuery.Event) => {
            this.filterSubCategoryHandler($(event.currentTarget) as JQuery<HTMLElement>);
        });
        $(this.selectors.resetButtons).off("click").click((event: JQuery.Event) => this.reset());
        $(this.selectors.activeGeneFilter).find(this.selectors.singleFilterRemoveButton)
        .off("click")
        .on("click", (event: JQuery.Event) => {
            this.clearGeneFilter();
            this.applyFilter();
        });
    }

    private applyFilter(): void {
        const requiredTypes: string[] = [];
        const requiredCategories: string[] = [];
        const geneQuery: string = this.getGeneQuery() || "";
        const selectors = this.selectors;
        for (const category of $(selectors.productTopLevel).toArray()) {
            const label = category.getAttribute(selectors.productAttribute) as string;
            const checkbox = $(category).children("input");
            const children = $(`${selectors.productBlockPrefix}-${label}`).find(selectors.productSubtype);
            if (checkbox.prop("indeterminate")) {
                children.each(function() {
                    const child = $(this);
                    if (!child.children("input").prop("checked")) {
                        return;
                    }
                    const tag = child.attr(selectors.productAttribute);
                    if (tag === undefined) {
                        return;
                    }
                    requiredTypes.push(tag);
                });
            } else if (checkbox.prop("checked")) {
                requiredCategories.push(label);
            }
        }
        if (requiredTypes.length === 0 && requiredCategories.length === 0) {
            $(this.selectors.activeFilterContainer).hide();
        } else {
            $(this.selectors.activeFilterContainer).show();
        }
        for (const region of this.regions) {
            let satisfied = true;
            for (const type of requiredTypes) {
                satisfied = satisfied && region.products.includes(type);
                if (!satisfied) {
                    break;
                }
            }
            for (const cat of requiredCategories) {
                satisfied = satisfied && region.product_categories.includes(cat);
                if (!satisfied) {
                    break;
                }
            }
            if (this.getGeneQuery()) {
                satisfied = satisfied && this.doesRegionMatchGene(region, geneQuery);
            }
            if (!satisfied) {
                this.hideRegion(region.anchor);
            } else {
                this.showRegion(region.anchor);
            }
        }
    }

    private clearGeneFilter(): void {
        $(this.selectors.geneFilterInput).val("");
        $(this.selectors.activeGeneFilter).hide().find("span").text("");
        clearTableFilter();
    }

    private filterByGene(value?: string) {
        if (value === undefined || value == null) {
            value = this.getGeneQuery();
        }
        if (value === "") {
            this.reset();
        }
        $(this.selectors.activeGeneFilter)
            .show()
            .find("span").text(value);
        this.applyFilter();
    }

    private hideRegion(anchor: string) {
        const targets = $(this.selectors.hideTargets.replaceAll("%ANCHOR%", anchor));
        targets.hide();
        this.hiddenElements = this.hiddenElements.add(targets);
    }

    private showRegion(anchor: string) {
        const targets = $(this.selectors.hideTargets.replaceAll("%ANCHOR%", anchor));
        targets.show();
        this.hiddenElements = this.hiddenElements.not(targets);
    }
}

/**
 * Sets up all relevant handlers and state for region filtering.
 *
 * @param regions - the regions for which to enable filtering
 * @param config - additional/non-default configuration options
 * @param geneTableData - a mapping of region anchor to the gene table's data
 */
export function createFilterHandlers(regions: IRegion[], config?: Partial<IConfig>,
                                     geneTableData?: Map<string, IOrfMapping>) {
    if (!config) {
        config = {};
    }
    if (!geneTableData) {
        geneTableData = new Map<string, IOrfMapping>();
    }
    const copy = Object.assign({}, config);
    return new Filters(regions, copy, geneTableData);
}
