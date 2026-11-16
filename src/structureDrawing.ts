/* License: GNU Affero General Public License v3 or later
   A copy of GNU AGPL v3 should have been included in this software package in LICENSE.txt. */

import SmilesDrawer from "smiles-drawer";

const COPY_ACTIVE = "Copied SMILES";
const COPY_DEFAULT = "Copy SMILES";
const COPY_FAILED = "Copy failed";

/**
 *  Draws the chemical structure within the referenced element, minimising
 *  wasted whitespace.
 *
 *  @param smiles: the SMILES string describing the structure
 *  @param svgId: the identifier of the SVG element to draw within
 *  @param options: options to pass through to SmilesDrawer
 */
function fillStructure(smiles: string, svgId: string, options: object): void {
    const smilesDrawer = new SmilesDrawer.SvgDrawer(options);
    SmilesDrawer.parse(smiles, (tree: object) => smilesDrawer.draw(tree, svgId, "light", false));
    const svg = document.getElementById(svgId) as SVGGraphicsElement | null;
    if (!svg) {
        return;
    }
    // bounding boxes aren't available if the SVG isn't displayed (vs hidden),
    // but smiles-drawer embeds a mask into the SVG that is the bounding box
    // so it can be pulled from there
    const mask = $(svg).find("mask").first();
    svg.setAttribute("viewBox", `${mask.attr("x") || 0} ${mask.attr("y") || 0} ${mask.attr("width") || 0} ${mask.attr("height") || 0}`);
}

/**
 *  Draws the chemical structure of a given element using the embedded SMILES.
 */
export function drawStructure(this: HTMLElement): void {
    const parent = $(this);
    const small = parent.find("svg.compound-always");
    const smallId = small.attr("id") || "";
    if (smallId === "") {
        return;
    }
    const height: number = parseInt($(small).attr("height") || "270", 10);
    const width: number = parseInt($(small).attr("width") || "270", 10);
    const options = {
        experimentalSSSR: true,
        fontSizeSmall: 5,  // "small" is the negative charge indicators,
                           // which were a little small (the default is 3)
        height,
        width,
    };
    const smiles = this.getAttribute("data-smiles") || "";
    // SmilesDrawer can't cope with drawing while hidden, so display
    // the element if it's hidden, draw it, then hide it again.
    // Since the depth isn't known, move it to the body,
    // then back to the beginning of the parent element
    const visible: boolean = $(small).is(":visible");
    if (!visible) {
        parent.detach(smallId);
        $("body").append(small);
    }
    fillStructure(smiles, smallId, options);
    if (!visible) {
        parent.prepend(small);
    }
    small.click(() => {
        const modal = $(this).children(".modal-container");
        modal.show();
        const target = modal.find("svg.compound-modal").first();
        if (typeof(target) === "undefined") {
            return;
        }
        const targetId = target.attr("id");
        if (!targetId) {
            return;
        }
        const modalOptions = {
            experimentalSSSR: true,
            fontSizeSmall: 5,  // "small" is the negative charge indicators,
                               // which were a little small (the default is 3)
        };
        // again, expand it first
        const modalExpanded: boolean = target.parent().parent().hasClass("expanded");
        if (!modalExpanded) {
            target.parent().css("display", "block");
        }
        fillStructure(smiles, targetId, modalOptions);
        if (!modalExpanded) {
            $(target).parent().removeAttr("style");
        }
        modal.off("click").click( () => { target.empty(); modal.hide(); });
    });

    $(small).parent().css("position", "relative");
    const copier: JQuery<HTMLElement> = $(small).parent().find(".smiles-copier");
    const state: JQuery<HTMLElement> = copier.find(".smiles-copier-state");
    state.remove();
    let timeout: ReturnType<typeof setTimeout> | null = null;
    copier.mouseenter(function(this: HTMLElement, event: JQuery.Event) {
        copier.append(`<span>${COPY_DEFAULT}</span>`);
        // setTimeout() returns a numeric value, which typescript allows as an
        // input type to clearTimeout, but requires an explicit `Timeout` type
        // for the assignment and that type can't be found
        // so just let typescript do the work for typing
        copier.click(function(this: HTMLElement, innerEvent: JQuery.Event) {
            navigator.clipboard.writeText(smiles).then(
                () => copier.children("span").html(COPY_ACTIVE),
                () => copier.children("span").html("Copy failed"),
            );
            if (timeout !== null) {
                clearTimeout(timeout);
            }
            timeout = setTimeout(() => {
                copier.children("span").html(COPY_DEFAULT);
                timeout = null;
            }, 2000);
        });
    });
    copier.mouseleave(function(this: HTMLElement, event: JQuery.Event) {
        if (timeout !== null) {
            clearTimeout(timeout);
        }
        copier.children("span").remove();
    });
}

/**
 *  Draws the chemical structure of all matching elements.
 */
export function drawStructures(): void {
  $(".compound-display").each(drawStructure);
}
