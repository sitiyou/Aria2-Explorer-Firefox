(function () {
    'use strict';

    var ariaNg = angular.module('ariaNg', [
        'ngRoute',
        'ngSanitize',
        'ngTouch',
        'ngMessages',
        'ngCookies',
        'ngAnimate',
        'pascalprecht.translate',
        'angularMoment',
        'ngWebSocket',
        'utf8-base64',
        'LocalStorageModule',
        'ui-notification',
        'angularBittorrentPeerid',
        'cgBusy',
        'angularPromiseButtons',
        'oitozero.ngSweetAlert',
        'angular-clipboard',
        'inputDropdown',
        angularDragula(angular)
    ]);

    var task = {};
    ariaNg.constant('ariaNgTask', task);
    var key = new URLSearchParams(window.location.search).get('rpc');

    if (!key) {
        return;
    }

    var matchServer = function (server) {
        var port = server.rpcPort ? ':' + server.rpcPort : '';
        var endpoint = server.protocol + '://' + server.rpcHost + port + '/' + server.rpcInterface;

        return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)).then(function (bytes) {
            var hash = Array.from(new Uint8Array(bytes), function (byte) {
                return byte.toString(16).padStart(2, '0');
            }).join('');

            return hash === key ? server : null;
        });
    };

    document.documentElement.removeAttribute('ng-app');
    angular.element(document).ready(function () {
        Promise.resolve().then(function () {
            task.options = JSON.parse(window.localStorage.getItem('AriaNg.Options'));
            var servers = [task.options].concat(task.options.extendRpcServers || []);

            return Promise.all(servers.map(matchServer));
        }).then(function (results) {
            var matches = results.filter(Boolean);
            if (matches.length !== 1) {
                throw new Error('Task RPC server is missing or ambiguous');
            }

            task.server = matches[0];
            angular.bootstrap(document, ['ariaNg']);
        }).catch(function (error) {
            document.body.textContent = window.chrome.i18n.getMessage('taskRpcError');
            window.console.error('Task RPC initialization failed', error.name);
        });
    });
}());
