/* License: GNU Affero General Public License v3 or later
   A copy of GNU AGPL v3 should have been included in this software package in LICENSE.txt. */

export function addDraggingHandler(element: HTMLElement): void {
    element.addEventListener("mousedown", function(e: MouseEvent) {
        const offsetX = e.clientX - parseInt(window.getComputedStyle(this).left, 10);
        const offsetY = e.clientY - parseInt(window.getComputedStyle(this).top, 10);

        function drag(childEvent: MouseEvent) {
            element.style.top = (childEvent.clientY - offsetY) + "px";
            element.style.left = (childEvent.clientX - offsetX) + "px";
        }

        function clear() {
            window.removeEventListener("mousemove", drag);
            window.removeEventListener("mouseup", clear);
        }

        window.addEventListener("mousemove", drag);
        window.addEventListener("mouseup", clear);
    });
}
