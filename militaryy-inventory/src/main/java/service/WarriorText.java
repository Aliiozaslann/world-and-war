package service;

/** Analiz motorlarının ortak çıktısı: dört başlığın metni ve varsa ek sorunun yanıtı. */
record WarriorText(String start, String causes, String losses, String outlook, String answer) {

    boolean isComplete(boolean answerExpected) {
        return filled(start) && filled(causes) && filled(losses) && filled(outlook) && (!answerExpected || filled(answer));
    }

    private static boolean filled(String value) {
        return value != null && !value.isBlank();
    }
}
