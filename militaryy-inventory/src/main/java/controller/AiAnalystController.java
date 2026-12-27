package controller;

import dto.AskWarriorRequest;
import dto.WarriorAnalysisResponse;
import dto.WarriorChatRequest;
import dto.WarriorChatResponse;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import service.AiAnalystService;
import service.WarriorChatService;

@RestController
@RequestMapping("/api/ai")
public class AiAnalystController {

    private final AiAnalystService aiAnalystService;
    private final WarriorChatService warriorChatService;

    public AiAnalystController(AiAnalystService aiAnalystService, WarriorChatService warriorChatService) {
        this.aiAnalystService = aiAnalystService;
        this.warriorChatService = warriorChatService;
    }

    @PostMapping("/ask-warrior")
    public WarriorAnalysisResponse askWarrior(@Valid @RequestBody AskWarriorRequest request) {
        return aiAnalystService.analyze(request.conflictId(), request.userQuestion());
    }

    /** Her sayfadaki Savaşçı paneli: ülke karşılaştırma, haber özeti, silah alımı özeti ve çatışma raporu. */
    @PostMapping("/warrior-chat")
    public WarriorChatResponse warriorChat(@Valid @RequestBody WarriorChatRequest request) {
        return warriorChatService.chat(request);
    }
}
