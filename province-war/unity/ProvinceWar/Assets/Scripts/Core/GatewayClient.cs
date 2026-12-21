using System;
using System.Text;
using System.Threading.Tasks;
using NativeWebSocket;
using UnityEngine;

namespace ProvinceWar.Core
{
    /// <summary>
    /// WebSocket client kết nối đến Game Gateway.
    /// Nhận events và dispatch RAW JSON string đến MatchStateManager.
    /// 
    /// FIX Phase 0: emit raw JSON thay vì GatewayEvent đã parse,
    /// vì JsonUtility.FromJson<GatewayEvent>(json) mất toàn bộ nested fields.
    /// Thêm auto-reconnect khi mất kết nối.
    /// </summary>
    public class GatewayClient : MonoBehaviour
    {
        [Header("Connection Settings")]
        [SerializeField] private string gatewayUrl = "ws://localhost:8765";
        [SerializeField] private string sessionId = "";
        [SerializeField] private ClientRole role = ClientRole.Unity;
        [SerializeField] private string authToken = "";

        [Header("Reconnect Settings")]
        [SerializeField] private float reconnectDelay = 3f;
        [SerializeField] private int maxReconnectAttempts = 10;

        private WebSocket websocket;
        private bool isConnecting = false;
        private bool isConnected = false;
        private int reconnectAttempts = 0;
        private bool shouldReconnect = true;

        public event Action OnConnected;
        public event Action<string> OnDisconnected;
        public event Action<string> OnRawEventReceived; // ← RAW JSON string

        public bool IsConnected => isConnected;

        private async void Start()
        {
            await Task.Delay(1000);
            await Connect();
        }

        public void SetSessionId(string id) => sessionId = id;

        public async Task Connect()
        {
            if (isConnecting || isConnected) return;
            if (string.IsNullOrEmpty(sessionId))
            {
                Debug.LogError("[GatewayClient] Session ID is not set!");
                return;
            }

            isConnecting = true;
            string url = $"{gatewayUrl}/ws?session_id={sessionId}&role={role.ToString().ToLower()}";
            if (!string.IsNullOrEmpty(authToken))
                url += $"&token={authToken}";
            Debug.Log($"[GatewayClient] Connecting to {url}");

            websocket = new WebSocket(url);

            websocket.OnOpen += () =>
            {
                Debug.Log("[GatewayClient] Connection open!");
                isConnecting = false;
                isConnected = true;
                reconnectAttempts = 0;
                OnConnected?.Invoke();
            };

            websocket.OnError += (e) =>
            {
                Debug.LogError($"[GatewayClient] Error: {e}");
                isConnecting = false;
            };

            websocket.OnClose += (e) =>
            {
                Debug.Log($"[GatewayClient] Connection closed: {e}");
                isConnecting = false;
                isConnected = false;
                OnDisconnected?.Invoke(e.ToString());
                TryReconnect();
            };

            websocket.OnMessage += (bytes) =>
            {
                var message = Encoding.UTF8.GetString(bytes);
                // Dispatch RAW JSON — MatchStateManager sẽ parse theo type
                OnRawEventReceived?.Invoke(message);
            };

            try
            {
                await websocket.Connect();
            }
            catch (Exception e)
            {
                Debug.LogError($"[GatewayClient] Connection failed: {e.Message}");
                isConnecting = false;
                TryReconnect();
            }
        }

        private async void TryReconnect()
        {
            if (!shouldReconnect) return;
            if (reconnectAttempts >= maxReconnectAttempts)
            {
                Debug.LogError("[GatewayClient] Max reconnect attempts reached.");
                return;
            }

            reconnectAttempts++;
            Debug.Log($"[GatewayClient] Reconnecting in {reconnectDelay}s " +
                      $"(attempt {reconnectAttempts}/{maxReconnectAttempts})");
            await Task.Delay((int)(reconnectDelay * 1000));
            await Connect();
        }

        void Update()
        {
#if !UNITY_WEBGL || UNITY_EDITOR
            if (websocket != null && websocket.State == WebSocketState.Open)
            {
                websocket.DispatchMessageQueue();
            }
#endif
        }

        private async void OnApplicationQuit()
        {
            shouldReconnect = false;
            await Disconnect();
        }

        public async Task Disconnect()
        {
            shouldReconnect = false;
            if (websocket != null && websocket.State == WebSocketState.Open)
            {
                await websocket.Close();
            }
        }

        public async Task SendMessage(string message)
        {
            if (websocket != null && websocket.State == WebSocketState.Open)
            {
                await websocket.SendText(message);
            }
        }
    }

    public enum ClientRole
    {
        Unity,
        Admin,
        Viewer
    }
}