package kr.yeongjong.bus;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/** 관리자가 보낸 알림 받기(앱이 꺼져 있어도). 보내는 쪽은 서버의 PushNotify.js */
public class PushService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) { ShiftStore.savePushToken(this, token); }

    @Override public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        String title = d.get("title"), body = d.get("body"), tag = d.get("tag");
        if (title == null || title.isEmpty()) return;
        if (tag != null && tag.startsWith("first-run-")) return;   // 첫 운행 1시간 전은 앱이 스스로 알리므로 겹치지 않게
        int id = 1000 + ((tag == null ? title + body : tag).hashCode() & 0xFFFFF);   // 알림마다 따로 보이게
        Notifier.alert(this, id, title, body == null ? "" : body);
    }
}
