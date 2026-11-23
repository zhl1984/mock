import Cookies from 'js-cookie';

const MAIN_SESSION_STORAGE_KEY = 'main-shuben-session';
const TOKEN_QUERY_KEYS = ['authToken', 'token'];
const USER_ID_QUERY_KEYS = ['authUserId', 'userId'];

window.Cookies = Cookies;

let hostname = document.location.hostname || document.location.host;

function getSearchToken(search: string) {
    let params = new URLSearchParams(search);
    for (let key of TOKEN_QUERY_KEYS) {
        let token = params.get(key);
        if (token) return token;
    }
    return '';
}

function getHashToken(hash: string) {
    let hashSearch = hash.replace(/^#/, '');
    if (!hashSearch) return '';
    return getSearchToken(hashSearch.startsWith('?') ? hashSearch : `?${hashSearch}`);
}

function getSearchUser(search: string) {
    let params = new URLSearchParams(search);
    let id = '';
    for (let key of USER_ID_QUERY_KEYS) {
        let value = params.get(key);
        if (value) {
            id = value;
            break;
        }
    }
    if (!id) return null;
    return {
        id,
        name: params.get('authUserName') || '',
        loginName: params.get('authLoginName') || '',
        nickname: params.get('authNickname') || '',
        username: params.get('authUsername') || '',
    };
}

function getHashUser(hash: string) {
    let hashSearch = hash.replace(/^#/, '');
    if (!hashSearch) return null;
    return getSearchUser(hashSearch.startsWith('?') ? hashSearch : `?${hashSearch}`);
}

function getMainSessionToken() {
    try {
        let rawSession = window.localStorage.getItem(MAIN_SESSION_STORAGE_KEY);
        if (!rawSession) return '';
        let session = JSON.parse(rawSession) as { token?: string };
        return session.token || '';
    } catch (error) {
        return '';
    }
}

export function getMainSessionUser() {
    let urlUser = getHashUser(window.location.hash) || getSearchUser(window.location.search);
    if (urlUser) return urlUser;

    try {
        let rawSession = window.localStorage.getItem(MAIN_SESSION_STORAGE_KEY);
        if (!rawSession) return null;
        let session = JSON.parse(rawSession) as {
            currentUser?: {
                id?: string | number;
                name?: string;
                loginName?: string;
                nickname?: string;
                username?: string;
            };
        };
        return session.currentUser || null;
    } catch (error) {
        return null;
    }
}

function normalizeToken(token: string) {
    token = token.trim();
    if (!token) return '';
    return token.startsWith('Bearer ') ? token : `Bearer ${token}`;
}

export default function useToken() {
    let token =
        getHashToken(window.location.hash) ||
        getSearchToken(window.location.search) ||
        getMainSessionToken() ||
        Cookies.get(`${hostname} token`) ||
        '';

    return normalizeToken(token);
}
