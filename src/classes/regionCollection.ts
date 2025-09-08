import {Region} from "./region.js";

export class RegionCollection {
    public readonly order: string[];
    public readonly regions: Region[];
    protected mapping: Map<string, Region>;

    constructor(regions: Region[] = []) {
        this.regions = regions;
        this.order = regions.map((region: Region) => region.anchor);
        this.mapping = new Map(regions.map((region: Region) => [region.anchor, region]));
    }

    public get(identifier: string): Region {
        const region = this.mapping.get(identifier);
        if (region === undefined) {
            throw RangeError(`unknown region: '${identifier}'`);
        }
        return region;
    }
}
