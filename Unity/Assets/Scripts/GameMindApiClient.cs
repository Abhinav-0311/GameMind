using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;
using GameMind.Contracts;

namespace GameMind
{
    public class GameMindApiClient : MonoBehaviour
    {
        [Serializable]
        private class NewChatDialogueRequest
        {
            public string npc_slug;
            public string player_message;
        }

        [Serializable]
        private class ChatDialogueRequest
        {
            public string npc_slug;
            public string player_message;
            public string conversation_id;
        }

        [Serializable]
        private class GenerateQuestRequest
        {
            public string npc_slug;
            public int player_level;
        }

        [Serializable]
        private class AcceptQuestRequest
        {
            public string quest_id;
            public string player_id;
        }

        [Serializable]
        private class UpdateQuestRequest
        {
            public string quest_id;
            public string player_id;
            public int objective_index;
            public int increment_amount = 1;
        }

        [Serializable]
        private class QuestProgressList
        {
            public QuestProgressResponse[] items;
        }

        [Serializable]
        private class GenerateHintRequest
        {
            public string quest_id;
            public string player_id;
            public int hint_level;
        }

        public static GameMindApiClient Instance { get; private set; }

        // The committed vertical slice is exercised against the approved
        // CyberRakshak workspace. Override this per scene for another project.
        [SerializeField] private string defaultProjectId = "cyberrakshak";
        [SerializeField] private string defaultPlayerId = "default_player";

        private void Awake()
        {
            if (Instance == null)
            {
                Instance = this;
                DontDestroyOnLoad(gameObject);
            }
            else
            {
                Destroy(gameObject);
            }
        }

        public IEnumerator SendChatDialogue(string npcSlug, string playerMessage, string conversationId, Action<DialogueChatResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            string url = $"{GameMindConfig.ApiBaseUrl}/api/v1/dialogue/chat";

            string jsonPayload = string.IsNullOrWhiteSpace(conversationId)
                ? JsonUtility.ToJson(new NewChatDialogueRequest
                {
                    npc_slug = npcSlug,
                    player_message = playerMessage
                })
                : JsonUtility.ToJson(new ChatDialogueRequest
                {
                    npc_slug = npcSlug,
                    player_message = playerMessage,
                    conversation_id = conversationId
                });

            using (UnityWebRequest request = new UnityWebRequest(url, "POST"))
            {
                byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonPayload);
                request.uploadHandler = new UploadHandlerRaw(bodyRaw);
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Content-Type", "application/json");
                request.SetRequestHeader("X-Game-Project-ID", defaultProjectId);
                request.SetRequestHeader("X-Player-ID", defaultPlayerId);
                request.timeout = GameMindConfig.TimeoutSeconds;

                yield return request.SendWebRequest();

                if (request.result == UnityWebRequest.Result.ConnectionError || request.result == UnityWebRequest.Result.ProtocolError)
                {
                    HandleError(request, onError);
                }
                else
                {
                    try
                    {
                        string responseText = request.downloadHandler.text;
                        DialogueChatResponse response = JsonUtility.FromJson<DialogueChatResponse>(responseText);
                        
                        // API version validation
                        if (response.api_version != GameMindConfig.ApiVersion)
                        {
                            Debug.LogWarning($"API Version Mismatch! Client: {GameMindConfig.ApiVersion}, Server: {response.api_version}");
                        }
                        
                        onSuccess?.Invoke(response);
                    }
                    catch (Exception ex)
                    {
                        ErrorEnvelope parsingError = new ErrorEnvelope
                        {
                            api_version = GameMindConfig.ApiVersion,
                            error = new ErrorDetail { code = "PARSING_ERROR", message = $"Failed to parse response: {ex.Message}" }
                        };
                        onError?.Invoke(parsingError);
                    }
                }
            }
        }

        public IEnumerator GenerateQuest(string npcSlug, int playerLevel, Action<QuestGeneratedResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            string url = $"{GameMindConfig.ApiBaseUrl}/api/v1/quests/generate";
            string jsonPayload = JsonUtility.ToJson(new GenerateQuestRequest
            {
                npc_slug = npcSlug,
                player_level = playerLevel
            });

            using (UnityWebRequest request = new UnityWebRequest(url, "POST"))
            {
                byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonPayload);
                request.uploadHandler = new UploadHandlerRaw(bodyRaw);
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Content-Type", "application/json");
                request.SetRequestHeader("X-Game-Project-ID", defaultProjectId);
                request.SetRequestHeader("X-Player-ID", defaultPlayerId);
                request.timeout = GameMindConfig.TimeoutSeconds;

                yield return request.SendWebRequest();

                if (request.result == UnityWebRequest.Result.ConnectionError || request.result == UnityWebRequest.Result.ProtocolError)
                {
                    HandleError(request, onError);
                }
                else
                {
                    try
                    {
                        string responseText = request.downloadHandler.text;
                        QuestGeneratedResponse response = JsonUtility.FromJson<QuestGeneratedResponse>(responseText);
                        
                        if (response.api_version != GameMindConfig.ApiVersion)
                        {
                            Debug.LogWarning($"API Version Mismatch! Client: {GameMindConfig.ApiVersion}, Server: {response.api_version}");
                        }
                        
                        onSuccess?.Invoke(response);
                    }
                    catch (Exception ex)
                    {
                        ErrorEnvelope parsingError = new ErrorEnvelope
                        {
                            api_version = GameMindConfig.ApiVersion,
                            error = new ErrorDetail { code = "PARSING_ERROR", message = $"Failed to parse response: {ex.Message}" }
                        };
                        onError?.Invoke(parsingError);
                    }
                }
            }
        }

        public IEnumerator GetRuntimeBundle(string blueprintId, Action<BlueprintRuntimeBundleResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            bool useLatestBundle = string.IsNullOrWhiteSpace(blueprintId) || blueprintId == "00000000-0000-0000-0000-000000000000";
            string url = useLatestBundle
                ? $"{GameMindConfig.ApiBaseUrl}/api/v1/blueprints/runtime/latest-bundle"
                : $"{GameMindConfig.ApiBaseUrl}/api/v1/blueprints/{blueprintId}/runtime-bundle";

            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.SetRequestHeader("X-Game-Project-ID", defaultProjectId);
                request.timeout = GameMindConfig.TimeoutSeconds;

                yield return request.SendWebRequest();

                if (request.result == UnityWebRequest.Result.ConnectionError || request.result == UnityWebRequest.Result.ProtocolError)
                {
                    HandleError(request, onError);
                }
                else
                {
                    try
                    {
                        string responseText = request.downloadHandler.text;
                        BlueprintRuntimeBundleResponse response = JsonUtility.FromJson<BlueprintRuntimeBundleResponse>(responseText);
                        onSuccess?.Invoke(response);
                    }
                    catch (Exception ex)
                    {
                        ErrorEnvelope parsingError = new ErrorEnvelope
                        {
                            api_version = GameMindConfig.ApiVersion,
                            error = new ErrorDetail { code = "PARSING_ERROR", message = $"Failed to parse response: {ex.Message}" }
                        };
                        onError?.Invoke(parsingError);
                    }
                }
            }
        }

        public IEnumerator GetQuestProgress(string questId, Action<QuestProgressResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            string playerId = UnityWebRequest.EscapeURL(defaultPlayerId);
            string url = $"{GameMindConfig.ApiBaseUrl}/api/v1/quests/progress?player_id={playerId}";
            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                yield return SendProgressRequest(request, json =>
                {
                    // JsonUtility requires an object at the root of a JSON response.
                    var progress = JsonUtility.FromJson<QuestProgressList>("{\"items\":" + json + "}");
                    return Array.Find(progress.items, entry => entry.quest_id == questId);
                }, onSuccess, onError);
            }
        }

        public IEnumerator AcceptQuest(string questId, Action<QuestProgressResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            var payload = new AcceptQuestRequest { quest_id = questId, player_id = defaultPlayerId };
            return PostQuestProgress("progress", JsonUtility.ToJson(payload), onSuccess, onError);
        }

        public IEnumerator ReachQuestObjective(string questId, int objectiveIndex, Action<QuestProgressResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            var payload = new UpdateQuestRequest
            {
                quest_id = questId, player_id = defaultPlayerId, objective_index = objectiveIndex
            };
            return PostQuestProgress("progress/update", JsonUtility.ToJson(payload), onSuccess, onError);
        }

        private IEnumerator PostQuestProgress(string path, string jsonPayload, Action<QuestProgressResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            string url = $"{GameMindConfig.ApiBaseUrl}/api/v1/quests/{path}";
            using (UnityWebRequest request = new UnityWebRequest(url, "POST"))
            {
                byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonPayload);
                request.uploadHandler = new UploadHandlerRaw(bodyRaw);
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Content-Type", "application/json");
                yield return SendProgressRequest(request, JsonUtility.FromJson<QuestProgressResponse>, onSuccess, onError);
            }
        }

        private IEnumerator SendProgressRequest(UnityWebRequest request, Func<string, QuestProgressResponse> parse,
            Action<QuestProgressResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            request.SetRequestHeader("X-Game-Project-ID", defaultProjectId);
            request.SetRequestHeader("X-Player-ID", defaultPlayerId);
            request.timeout = GameMindConfig.TimeoutSeconds;
            yield return request.SendWebRequest();
            if (request.result != UnityWebRequest.Result.Success)
            {
                HandleError(request, onError);
                yield break;
            }

            QuestProgressResponse progress;
            try
            {
                progress = parse(request.downloadHandler.text);
            }
            catch (Exception ex)
            {
                onError?.Invoke(new ErrorEnvelope
                {
                    api_version = GameMindConfig.ApiVersion,
                    error = new ErrorDetail { code = "PARSING_ERROR", message = $"Failed to parse response: {ex.Message}" }
                });
                yield break;
            }
            onSuccess?.Invoke(progress);
        }

        public IEnumerator GenerateHint(string questId, int hintLevel, Action<HintResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            string url = $"{GameMindConfig.ApiBaseUrl}/api/v1/hints/generate";
            string jsonPayload = JsonUtility.ToJson(new GenerateHintRequest
            {
                quest_id = questId,
                player_id = defaultPlayerId,
                hint_level = hintLevel
            });

            using (UnityWebRequest request = new UnityWebRequest(url, "POST"))
            {
                byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonPayload);
                request.uploadHandler = new UploadHandlerRaw(bodyRaw);
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Content-Type", "application/json");
                request.SetRequestHeader("X-Game-Project-ID", defaultProjectId);
                request.SetRequestHeader("X-Player-ID", defaultPlayerId);
                request.timeout = GameMindConfig.TimeoutSeconds;

                yield return request.SendWebRequest();

                if (request.result == UnityWebRequest.Result.ConnectionError || request.result == UnityWebRequest.Result.ProtocolError)
                {
                    HandleError(request, onError);
                }
                else
                {
                    try
                    {
                        string responseText = request.downloadHandler.text;
                        HintResponse response = JsonUtility.FromJson<HintResponse>(responseText);
                        onSuccess?.Invoke(response);
                    }
                    catch (Exception ex)
                    {
                        ErrorEnvelope parsingError = new ErrorEnvelope
                        {
                            api_version = GameMindConfig.ApiVersion,
                            error = new ErrorDetail { code = "PARSING_ERROR", message = $"Failed to parse response: {ex.Message}" }
                        };
                        onError?.Invoke(parsingError);
                    }
                }
            }
        }

        public IEnumerator GetHintStatus(string questId, Action<HintStatusResponse> onSuccess, Action<ErrorEnvelope> onError)
        {
            string url = $"{GameMindConfig.ApiBaseUrl}/api/v1/hints/status?quest_id={UnityWebRequest.EscapeURL(questId)}&player_id={UnityWebRequest.EscapeURL(defaultPlayerId)}";

            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.SetRequestHeader("X-Game-Project-ID", defaultProjectId);
                request.SetRequestHeader("X-Player-ID", defaultPlayerId);
                request.timeout = GameMindConfig.TimeoutSeconds;

                yield return request.SendWebRequest();

                if (request.result == UnityWebRequest.Result.ConnectionError || request.result == UnityWebRequest.Result.ProtocolError)
                {
                    HandleError(request, onError);
                }
                else
                {
                    try
                    {
                        string responseText = request.downloadHandler.text;
                        HintStatusResponse response = JsonUtility.FromJson<HintStatusResponse>(responseText);
                        onSuccess?.Invoke(response);
                    }
                    catch (Exception ex)
                    {
                        ErrorEnvelope parsingError = new ErrorEnvelope
                        {
                            api_version = GameMindConfig.ApiVersion,
                            error = new ErrorDetail { code = "PARSING_ERROR", message = $"Failed to parse response: {ex.Message}" }
                        };
                        onError?.Invoke(parsingError);
                    }
                }
            }
        }

        private void HandleError(UnityWebRequest request, Action<ErrorEnvelope> onError)
        {
            string responseText = request.downloadHandler?.text;
            string message = ExtractErrorMessage(responseText, request);

            if (!string.IsNullOrEmpty(responseText))
            {
                try
                {
                    ErrorEnvelope serverError = JsonUtility.FromJson<ErrorEnvelope>(responseText);
                    if (serverError != null)
                    {
                        serverError.raw_message = message;
                        if (serverError.error == null)
                        {
                            serverError.error = new ErrorDetail
                            {
                                code = "HTTP_ERROR",
                                message = message
                            };
                        }
                        else if (string.IsNullOrEmpty(serverError.error.message))
                        {
                            serverError.error.message = message;
                        }
                        onError?.Invoke(serverError);
                        return;
                    }
                }
                catch {}
            }

            ErrorEnvelope error = new ErrorEnvelope
            {
                api_version = GameMindConfig.ApiVersion,
                raw_message = message,
                error = new ErrorDetail
                {
                    code = "HTTP_ERROR",
                    message = message
                }
            };
            onError?.Invoke(error);
        }

        private string ExtractErrorMessage(string responseText, UnityWebRequest request)
        {
            if (!string.IsNullOrEmpty(responseText))
            {
                const string detailPrefix = "\"detail\":\"";
                int detailStart = responseText.IndexOf(detailPrefix, StringComparison.Ordinal);
                if (detailStart >= 0)
                {
                    detailStart += detailPrefix.Length;
                    int detailEnd = responseText.IndexOf("\"", detailStart, StringComparison.Ordinal);
                    if (detailEnd > detailStart)
                    {
                        return responseText.Substring(detailStart, detailEnd - detailStart)
                            .Replace("\\\"", "\"")
                            .Replace("\\n", "\n");
                    }
                }

                const string messagePrefix = "\"msg\":\"";
                int messageStart = responseText.IndexOf(messagePrefix, StringComparison.Ordinal);
                if (messageStart >= 0)
                {
                    messageStart += messagePrefix.Length;
                    int messageEnd = responseText.IndexOf("\"", messageStart, StringComparison.Ordinal);
                    if (messageEnd > messageStart)
                    {
                        return responseText.Substring(messageStart, messageEnd - messageStart)
                            .Replace("\\\"", "\"")
                            .Replace("\\n", "\n");
                    }
                }

                return responseText;
            }

            return $"HTTP Request failed with result {request.result}. Error: {request.error}";
        }
    }
}
