/* License: GNU Affero General Public License v3 or later
   A copy of GNU AGPL v3 should have been included in this software package in LICENSE.txt. */

interface IOffset {
    left: number;
    top: number;
}

function removeTimeout(tooltip: JQuery<HTMLElement>): void {
    if (tooltip.data("timeout")) {
        clearTimeout(tooltip.data("timeout"));
    }
    tooltip.data("timeout", null);
}

function renewTimeout(tooltip: JQuery<HTMLElement>, callback: () => void, duration: number): void {
    removeTimeout(tooltip);
    tooltip.data("timeout", setTimeout(callback, duration));
}

export function displayTooltip(tooltip: JQuery<HTMLElement>, offset: IOffset) {
    if (tooltip.is(":visible")) {
        removeTimeout(tooltip);
        tooltip.hide();
    }
    renewTimeout(tooltip, () => tooltip.slideUp("fast"), 5000);
    tooltip.css("top", offset.top + 30)
        .css("left", offset.left + 10)
        .show()
        .off("click")
        .off("mouseenter")
        .off("mouseleave")
        .click(function() {$(this).hide(); })
        .on("mouseenter", () => removeTimeout(tooltip))
        .on("mouseleave", () => renewTimeout(tooltip, () => tooltip.slideUp("fast"), 5000))
        ;
}
