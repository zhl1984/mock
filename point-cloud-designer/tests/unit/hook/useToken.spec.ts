import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getMainSessionUser } from '../../../src/hook/useToken';

describe('getMainSessionUser', () => {
    beforeEach(() => {
        window.location.hash = '';
        window.localStorage.clear();
    });

    afterEach(() => {
        window.localStorage.clear();
        window.location.hash = '';
    });

    it('优先读取跳转 hash 中携带的当前用户', () => {
        window.location.hash =
            'authToken=test&authUserId=12&authUserName=%E5%BC%A0%E4%B8%89&authLoginName=zhangsan';

        expect(getMainSessionUser()).toMatchObject({
            id: '12',
            name: '张三',
            loginName: 'zhangsan',
        });
    });

    it('没有跳转用户参数时读取 main 的同源 session', () => {
        window.localStorage.setItem(
            'main-shuben-session',
            JSON.stringify({
                currentUser: {
                    id: '15',
                    name: '李四',
                    loginName: 'lisi',
                },
            }),
        );

        expect(getMainSessionUser()).toMatchObject({
            id: '15',
            name: '李四',
            loginName: 'lisi',
        });
    });
});
