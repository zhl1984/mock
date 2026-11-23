import queryString from 'query-string';

function flattenQuery(raw: Record<string, any>): Record<string, string> {
    return Object.keys(raw).reduce((result, key) => {
        const value = raw[key];
        result[key] = Array.isArray(value) ? value[0] || '' : value || '';
        return result;
    }, {} as Record<string, string>);
}

/** Parse query from hash, e.g. `#/?mode=qc` or `#?mode=qc`. */
function parseHashQuery(): Record<string, string> {
    const hash = location.hash || '';
    if (!hash) return {};
    const qIndex = hash.indexOf('?');
    if (qIndex < 0) return {};
    return flattenQuery(queryString.parse(hash.slice(qIndex + 1)));
}

export default function useQuery() {
    // search takes precedence over hash (e.g. `?mode=qc` wins over `#/?mode=annotate`)
    const fromHash = parseHashQuery();
    const fromSearch = flattenQuery(queryString.parse(location.search || ''));
    return { ...fromHash, ...fromSearch };
}
