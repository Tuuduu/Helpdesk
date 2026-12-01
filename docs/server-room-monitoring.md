# Серверийн өрөөний хяналт + Microsoft 365 / Teams мэдэгдэл

Энэ баримт нь (1) агааржуулагчийн хяналт, (2) M365 имэйл, (3) Teams мэдэгдлийг
ажиллуулахад шаардлагатай тохиргоог тайлбарлана.

---

## 1. Агааржуулагчийн хяналт (Modbus RTU over TCP)

Ажиллаж эхэлсэн — нэмэлт тохиргоо шаардахгүй. Утгуудыг өөрчлөх бол:

`backend/src/BishreltHelpdesk.API/appsettings.json` → `AirConditioner`

| Түлхүүр | Анхдагч | Тайлбар |
|---|---|---|
| `Enabled` | `true` | `false` бол хяналт бүрэн унтарна (UI ч харагдахгүй) |
| `Host` / `Port` | `192.168.201.110` / `4196` | ZLAN gateway-ийн transparent serial порт |
| `SlaveId` | `1` | Modbus slave хаяг |
| `StartAddress` | `48` | Уншиж эхлэх регистрийн хаяг |
| `RegisterCount` | `2` | Уншиж буй регистрийн тоо |
| `TempRegisterOffset` | `0` | Блок доторх температурын байрлал (⇒ reg48) |
| `HumidityRegisterOffset` | `1` | Блок доторх чийгшлийн байрлал (⇒ reg49) |
| `TimeoutSeconds` | `4` | Холбогдох + унших нийт хугацаа |
| `PollSeconds` | `45` | Сарвалтын давтамж (gateway-г дарамтлахгүй) |
| `OfflineAfterFailures` | `3` | Хэдэн удаа дараалан унтарсны дараа "офлайн" гэж үзэх |
| `AlertCooldownMinutes` | `30` | Асуудал үргэлжилвэл дахин сануулах хугацаа |
| `SensorFaultCooldownMinutes` | `360` | Мэдрэгчийн алдаа үргэлжилвэл дахин сануулах хугацаа (засагдах хүртэл өөрөө арилдаггүй тул урт) |
| `SensorFaultAfterReads` | `2` | Сүүлийн `SensorFaultWindowReads` уншилтын хэд нь алдаатай байвал мэдэгдэх (ганц удаагийн -999-д мэдэгдэхгүй; UI шууд харуулна) |
| `SensorFaultWindowReads` | `4` | Дээрх гулсах цонхны урт (ээлжилж савлах сул кабелийг ч илрүүлнэ) |
| `SensorFaultRecoveryHoldMinutes` | `30` | Мэдрэгч "сэргэлээ" гэж зарлахаас өмнө тогтвортой байх хугацаа (сул кабелиар савлахад спамгүй) |
| `Hysteresis` | `0.5` | Хилийн ойролцоо чичрэхээс сэргийлэх зай |
| `RecoveryHoldMinutes` | `5` | "Сэргэлээ" зарлахаас өмнө тогтвортой байх хугацаа |
| `Thresholds.TempMin` / `TempMax` | `18` / `27` | °C |
| `Thresholds.HumidityMin` / `HumidityMax` | `20` / `75` | %RH |

### Register mapping (бодитоор шалгасан)

| Регистр | Утга | Жишээ |
|---|---|---|
| **48** | Температур × 10 | `204` → 20.4 °C |
| **49** | Чийгшил × 10 | `587` → 58.7 %RH |
| 0–47 | Төхөөрөмжийн **тохируулга/setpoint** — хэмжилт БИШ | — |

> Эхэндээ reg0/reg1-ийг хэмжилт гэж үзсэн нь буруу байсан (тэдгээр нь
> тохируулгын утга). Одоо reg48/49-ийг уншиж байна.

Хоёр регистрийг хоёуланг нь **INT16 (тэмдэгтэй)** гэж уншина.

### Мэдрэгчийн алдаа (`-999`)

Агааржуулагчийн температур/чийгшлийн датчик **салсан эсвэл гэмтсэн** үед
хянагч reg48/49-д `0xFC19` = **-999** буцаадаг (холболт, CRC хэвийн хэвээр).
Өмнө нь үүнийг бодит утга гэж үзээд **-99.9 °C / 6453.7 %RH** гэж харуулж,
"температур хэт бага", "чийгшил хэт өндөр" гэсэн худал сэрэмжлэлийг 30 минут
тутам илгээж байсан (2026-11-26-ны тохиолдол).

Одоо:
- `-999` эсвэл физик мужаас гадуурх утга (температур -40…80 °C,
  чийгшил 0…100 %RH-ээс гадуур) → тухайн хэмжигдэхүүн **"Мэдрэгчийн алдаа"**,
  утга нь `null`, хязгаартай харьцуулахгүй.
- Төлөв: `SensorFault` (UI дээр "Мэдрэгчийн алдаа"). Нэг мэдрэгч хэвийн
  бөгөөд хязгаараас гарсан бол `Alert` давуу.
- Админуудад **нэг** "⚠ агааржуулагчийн мэдрэгч алдаатай" мэдэгдэл,
  үргэлжилбэл `SensorFaultCooldownMinutes` (6 цаг) тутам сануулга; засагдахад
  "мэдрэгч сэргэлээ" мэдэгдэл.

> Шинэ `SensorFault` төлөвийг зөв харуулахын тулд **frontend-ийг backend-тэй
> хамт** шинэчилнэ. Хуучин frontend үүнийг саарал "Тодорхойгүй" гэж харуулна.

### Хязгаар гараар тохируулах (SuperAdmin)

Хянах самбарын "Серверийн өрөө" карт → **"Хязгаар"** товч → температур ба
чийгшлийн доод/дээд хязгаарыг оруулж хадгална. Хадгалмагц мониторинг шууд
дахин уншиж, төлөв ба сэрэмжлэл шинэ хязгаараар тооцогдоно (идэвхтэй байсан
сэрэмжлэл шинэ хязгаарт багтвал 5 минутын дараа "хэвийн боллоо" нэг удаа явна).
"Анхдагч руу буцаах" нь appsettings-ийн `Thresholds` руу буцаана.

- Дүрэм: температур −40…80 °C, чийгшил 0…100 %RH, дээд нь доодоосоо ≥ 1-ээр их.
- API: `PUT /api/monitoring/ac-thresholds` `{ "tempMin": 16, "tempMax": 27, "humidityMin": 15, "humidityMax": 75 }`,
  `DELETE /api/monitoring/ac-thresholds`
- Хадгалалт: `app_configs` хүснэгтийн `ac_thresholds` түлхүүр (JSON) — appsettings-ийг давна.
  Гэмтсэн/буруу утгатай бол анхдагч хэрэглэгдэнэ.

### Мэдэгдэл түр унтраах (SuperAdmin)

Хянах самбарын "Серверийн өрөө" карт дээр SuperAdmin **"Мэдэгдэл унтраах"**
сонголтоор (1 цаг / 8 цаг / 24 цаг / 3 хоног / гараар асаах хүртэл)
агааржуулагчийн мэдэгдлийг **бүх админд** түр зогсооно. Хяналт, UI хэвээр
ажиллана — зөвхөн мэдэгдэл (хонх, имэйл, Teams) явахгүй. Унтраалттай үед карт
болон Topbar дээр 🔕 тэмдэг харагдана. Хугацаа дуусах эсвэл "Асаах" дарахад
үргэлжилж буй асуудлууд дахин мэдэгдэнэ.

- API: `POST /api/monitoring/ac-alerts/mute` `{ "hours": 24 }` (`hours: null` → гараар асаах хүртэл, 1–720),
  `DELETE /api/monitoring/ac-alerts/mute`
- Хадгалалт: `app_configs` хүснэгтийн `ac_alerts_mute` түлхүүр (JSON) — апп дахин асахад хадгалагдана.

**Засах арга:** серверийн өрөөнд агааржуулагчийн дэлгэц дээрх alarm-ыг харж,
буцах агаарын (return air) температур/чийгшлийн датчик, түүний кабель,
холбогчийг шалгана. Датчик хэвийн болмогц систем өөрөө бодит утга харуулна.

**Хязгаарын тухай анхаарах зүйл.** Ажиглалтаар өрөө **59–70 %RH** хооронд
хэлбэлздэг. Захиалгаар `HumidityMax = 70` болгосон — өөрөөр хэлбэл зөвхөн
70%-иас давсан үед л мэдэгдэнэ (hysteresis 0.5 тул 69.5%-д буцаж унтарна).

Дата төвийн олон улсын зөвлөмж (ASHRAE) нь дээд тал нь **60 %RH** гэдгийг
тэмдэглэе — тэгэхээр 70 гэдэг нь "мэдэгдэл ирэхгүй" гэсэн үг болохоос
"нөхцөл хэвийн" гэсэн үг биш. Урт хугацаанд конденсац/зэврэлтээс сэргийлэхийн
тулд чийгшлийг өөрийг нь бууруулах (чийг сорогч) нь жинхэнэ шийдэл.

**Хаана харагдах вэ:**
- Topbar дээр байнга (бүх хуудсанд) — Admin ба SuperAdmin
- Хянах самбар дээр дэлгэрэнгүй карт (хязгаарын зурвас, асуудлын жагсаалт)

**Сэрэмжлэл** нь дараах үед бүх идэвхтэй Admin/SuperAdmin рүү явна:
температур/чийгшил хязгаараас гарах, эсвэл агааржуулагч холбогдохгүй болох.
Хэвийн болоход "сэргэлээ" мэдэгдэл нэг удаа явна.

---

## 2. ⚠ Нууц үгийг ХААНА хадгалах вэ

`appsettings.json` нь **git-д хянагддаг**. Нууц утгыг тэнд бичиж болохгүй —
`ClientSecret`, `Password`, Teams workflow URL зэрэг нь бүгд нэвтрэх эрхтэй тэнцүү.

**Хөгжүүлэлтэд** (User Secrets):

```bash
cd backend/src/BishreltHelpdesk.API
dotnet user-secrets init
dotnet user-secrets set "ExternalNotifications:Graph:ClientSecret" "<нууц>"
```

**Серверт** (орчны хувьсагч — давхар доод зураас нь шат заана):

```
ExternalNotifications__Graph__ClientSecret=<нууц>
ExternalNotifications__Teams__WorkflowUrl=<url>
```

---

## 3. Microsoft 365 имэйл (Graph API)

> **Яагаад SMTP биш вэ:** Exchange Online дахь SMTP AUTH-ийн Basic authentication
> 2026 оны 12-р сарын эцсээр анхдагчаар унтарч, 2027 онд бүрмөсөн хаагдана.
> Graph нь нууц үг хадгалах шаардлагагүй, орчин үеийн зөв арга.
> SMTP-г нөөц болгон үлдээсэн (`Email:Enabled`).

**Алхмууд:**

1. **Entra ID → App registrations → New registration**
   - Нэр: `Bishrelt Helpdesk Notifier`, single tenant, redirect URI хэрэггүй
   - Тэмдэглэж авах: **Directory (tenant) ID**, **Application (client) ID**
2. **Certificates & secrets → New client secret** (эсвэл сертификат)
3. **API permissions → Microsoft Graph → Application permissions → `Mail.Send`**
   → дараа нь **Grant admin consent** (заавал — Global Admin хийнэ)
4. **⚠ ХАМГИЙН ЧУХАЛ — зөвхөн нэг хайрцгаар хязгаарлах.** `Mail.Send` нь
   анхдагчаар **байгууллагын БҮХ хүний нэрээс** илгээх эрх өгдөг. Exchange
   талд хязгаарлахгүй бол нууц үг алдагдвал захирлын нэрээс мэйл явуулж болно.

   ```powershell
   Connect-ExchangeOnline
   New-ManagementScope -Name "HelpdeskSender" `
     -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'helpdesk@bishrelt.mn'"
   New-ManagementRoleAssignment -App <enterprise-app-object-id> `
     -Role "Application Mail.Send" -CustomResourceScope "HelpdeskSender"
   Test-ServicePrincipalAuthorization -Identity <client-id> -Resource helpdesk@bishrelt.mn
   ```

   > RBAC ашиглавал Entra дээрх `Mail.Send` consent-ыг **устгах** ёстой —
   > эс тэгвээс хоёр эрх нэгдэж, хязгаарлалт үйлчлэхгүй.

5. **Тохиргоо** (нууцыг env/user-secrets-ээр):

```json
"ExternalNotifications": {
  "PublicBaseUrl": "https://helpdesk.bishrelt.mn",
  "Graph": {
    "Enabled": true,
    "TenantId": "<directory-id>",
    "ClientId": "<application-id>",
    "ClientSecret": "",
    "SenderMailbox": "helpdesk@bishrelt.mn"
  }
}
```

`SenderMailbox` нь лицензтэй эсвэл shared mailbox байх ёстой (shared нь лиценз шаардахгүй).

---

## 4. Teams мэдэгдэл

> **Анхаар:** хуучин "Incoming Webhook" (Office 365 Connectors)-ийг Microsoft
> **2026 оны 5-р сард унтраасан**. Одоо Power Automate Workflow ашиглана.

**Хувь хүн рүү шууд мэдэгдэх (гол зам):**

1. Teams → **Workflows** апп → **Create from blank**
2. Trigger: **When a Teams webhook request is received** (Who can trigger: "Anyone")
3. Action: **Post message in a chat or channel** → Post as **Flow bot** →
   Post in **Chat with Flow bot** → Recipient-д trigger-ийн `recipient` талбарыг холбох
4. Мессежид `attachments` доторх Adaptive Card-ыг ашиглах (эсвэл `title`/`message`)
5. Үүссэн HTTP URL-ыг тохиргоонд:

```
ExternalNotifications__Teams__WorkflowUrl=<workflow-http-url>
```

**Багийн суваг руу нийтийн мэдээлэл (нэмэлт):** ижил аргаар өөр flow үүсгээд
`ExternalNotifications__Teams__ChannelWorkflowUrl` -д хийнэ.

**Систем илгээх өгөгдөл** (flow дотор ашиглана):

```json
{
  "recipient": "user@bishrelt.mn",
  "recipientName": "Овог Нэр",
  "title": "Танд тикет хуваарилагдлаа",
  "message": "TK-0001 — Принтер ажиллахгүй",
  "link": "https://helpdesk.bishrelt.mn/tickets/<id>",
  "type": "message",
  "attachments": [{ "contentType": "application/vnd.microsoft.card.adaptive", "content": { } }]
}
```

**Хязгаарлалтууд (мэдэж байх нь зүйтэй):**
- Flow bot-д **300 секундэд 25 хүсэлт** гэсэн хязгаар бий. Нэг тикет 5 хүнд
  мэдэгдвэл 5 хүсэлт зарцуулна.
- Flow нь **хүний данс дээр** үүсдэг тул тэр хүн гарвал ажиллахаа болино —
  service данс дээр үүсгэж, хамтран эзэмшигч нэмнэ үү.
- Graph API-аар app-only чат мессеж илгээх **боломжгүй** (Microsoft зөвшөөрдөггүй)
  — тиймээс Workflow нь цорын ганц бодит зам.

---

## 5. Юу нь одоо ажиллаж байна вэ

| Хэсэг | Төлөв |
|---|---|
| Агааржуулагч унших + UI | ✅ Ажиллаж байна (тохиргоо шаардахгүй) |
| Систем доторх мэдэгдэл (хонх) | ✅ Ажиллаж байна |
| Дуут мэдэгдэл | ✅ Ажиллаж байна |
| Имэйл (Graph) | ⚙ Дээрх 3-р хэсгийг гүйцэтгэсний дараа |
| Teams | ⚙ Дээрх 4-р хэсгийг гүйцэтгэсний дараа |

Имэйл/Teams тохируулаагүй байхад систем **чимээгүй алгасна** — алдаа гарахгүй,
систем доторх мэдэгдэл хэвийн ажиллана.
