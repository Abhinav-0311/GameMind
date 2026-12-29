Shader "GameMind/Stage"
{
    Properties
    {
        _Color ("Color", Color) = (1, 1, 1, 1)
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            fixed4 _Color;

            struct VertexOutput
            {
                float4 position : SV_POSITION;
                half3 normal : TEXCOORD0;
            };

            VertexOutput vert(appdata_base vertex)
            {
                VertexOutput output;
                output.position = UnityObjectToClipPos(vertex.vertex);
                output.normal = UnityObjectToWorldNormal(vertex.normal);
                return output;
            }

            fixed4 frag(VertexOutput input) : SV_Target
            {
                const half3 light = half3(-0.36, 0.86, -0.36);
                half shade = 0.52 + 0.48 * saturate(dot(normalize(input.normal), light));
                return fixed4(_Color.rgb * shade, 1);
            }
            ENDCG
        }
    }
}
