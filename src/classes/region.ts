import {ICluster, IOrf, IRegion, ISites, ISource} from "./pythonStructures.js";

export class Region implements IRegion {
    public static clone(other: IRegion) {
        return new this(
            other.anchor, other.start, other.end, other.idx, other.sites, other.clusters,
            other.orfs, other.label, other.products, other.product_categories, other.cssClass,
            other.sources,
        );
    }

    protected orfByName: Map<string, IOrf>;

    // since these match the python export, naming won't always be JS styled
    constructor(
        readonly anchor: string,
        readonly start: number,
        readonly end: number,
        readonly idx: number,
        readonly sites: ISites,
        readonly clusters: ICluster[],
        readonly orfs: IOrf[],
        readonly label: string,
        readonly products: string[],
        // tslint:disable-next-line:variable-name  comes from python
        readonly product_categories: string[],
        readonly cssClass: string,
        readonly sources?: ISource[],
    ) {
        this.orfByName = new Map(this.orfs.map((orf: IOrf) => [orf.locus_tag, orf]));
    }

    public hasOrf(name: string): boolean {
        return this.orfByName.has(name);
    }

    public getOrf(name: string): IOrf {
        const orf = this.orfByName.get(name);
        if (orf === undefined) {
            throw new RangeError(`Region ${this.anchor} has no ORF named ${name}`);
        }
        return orf;
    }
}
