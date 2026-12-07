// Notificações locais do timer: avisam o fim do foco ou da pausa, mesmo com o app em segundo plano.
import { getSettings } from '@/database/settings';

// No Expo Go do Android, o expo-notifications lança erro já no import (push remoto foi removido no SDK 53).
// Carregamos com try/catch: lá vira só um aviso e o timer segue sem notificações. Em build de desenvolvimento e no iOS funciona normal.
let Notifications: typeof import('expo-notifications') | null = null;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
} catch {
    console.warn('Notificações indisponíveis neste ambiente (Expo Go no Android). Use um development build (npx expo run:android) para receber os avisos do timer.');
}

Notifications?.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: getSettings().sound,
        shouldSetBadge: false,
    }),
});

let permissionAsked = false;

async function canNotify(): Promise<boolean> {
    if (!Notifications) return false;
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (permissionAsked) return false;
    permissionAsked = true;
    return (await Notifications.requestPermissionsAsync()).granted;
}

// Agenda de uma vez o aviso de cada fim de fase da sessão (com o app fechado nada mais seria agendado).
// Devolve os ids para cancelar quando o timer pausar, mudar ou acabar.
export async function schedulePhaseEnds(ends: { phase: 'focus' | 'break'; seconds: number }[]): Promise<string[]> {
    try {
        const N = Notifications;
        if (!N || ends.length === 0 || !(await canNotify())) return [];
        const sound = getSettings().sound;
        const ids = await Promise.all(ends.filter((e) => e.seconds >= 1).map((e) =>
            N.scheduleNotificationAsync({
                content: e.phase === 'focus'
                    ? { title: 'Pomodoro concluído', body: 'Hora da pausa.', sound }
                    : { title: 'Pausa encerrada', body: 'Hora de voltar ao foco.', sound },
                trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(e.seconds) },
            })
        ));
        return ids;
    } catch {
        return []; // sem notificação o timer continua funcionando
    }
}

export function cancelPhaseEnds(ids: string[]) {
    for (const id of ids) Notifications?.cancelScheduledNotificationAsync(id).catch(() => {});
}
