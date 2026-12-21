using UnityEngine;
using UnityEngine.UI;
using TMPro;

namespace ProvinceWar.UI
{
    /// <summary>
    /// Hiển thị thanh kéo co.
    /// Thiết kế minimalist: thanh ngang mảnh, marker ở giữa.
    /// </summary>
    public class RopeUI : MonoBehaviour
    {
        [Header("UI Elements")]
        [SerializeField] private RectTransform ropeBar;
        [SerializeField] private RectTransform marker;
        [SerializeField] private TextMeshProUGUI ropeValueText;

        [Header("Settings")]
        [SerializeField] private float ropeMax = 1000f;
        [SerializeField] private float barWidth = 800f;
        [SerializeField] private float lerpSpeed = 5f;

        private float currentMarkerPosition = 0f;
        private float targetMarkerPosition = 0f;

        private void Update()
        {
            // Smooth interpolation
            currentMarkerPosition = Mathf.Lerp(currentMarkerPosition, targetMarkerPosition, Time.deltaTime * lerpSpeed);
            marker.anchoredPosition = new Vector2(currentMarkerPosition, marker.anchoredPosition.y);
        }

        public void UpdateRope(float ropePosition)
        {
            // Map rope position (-1000 to +1000) to UI position
            float normalizedPosition = ropePosition / ropeMax; // -1 to +1
            targetMarkerPosition = normalizedPosition * (barWidth / 2f);

            if (ropeValueText != null)
            {
                ropeValueText.text = $"{ropePosition:+0.0;-0.0}";
            }
        }
    }
}