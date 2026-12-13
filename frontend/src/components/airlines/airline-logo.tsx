"use client";

import React, { useState } from "react";
import { identifyCarrier } from "@/lib/airlines";
import { cn } from "@/lib/utils";

export interface AirlineLogoProps {
  airlineName?: string;
  iataCode?: string;
  logoUrl?: string;
  className?: string;
  size?: number | string;
}

/**
 * Official EgyptAir Logo
 * Authentic Horus falcon emblem from soaring-symbols on EgyptAir royal navy (#002855).
 */
export function EgyptAirLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-[#CFA052]/30 select-none bg-[#002855]",
        className
      )}
      title="EgyptAir"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[72%] h-[72%]"
      >
        <title>EgyptAir</title>
        <path
          fill="#FFFFFF"
          fillRule="evenodd"
          d="M16.3402 5.294C16.9902 6.064 17.9402 6.34 18.5462 5.896 18.9262 5.616 19.0662 5.109 18.9842 4.556 19.3442 4.61 19.6952 4.719 20.1142 4.887 20.3202 4.957 20.5672 4.092 20.2462 4.062 16.8002 3.566 14.8862 6.348 14.9332 6.303 15.4652 5.903 15.9052 5.563 16.3402 5.294M18.3062 5.612C17.8512 5.982 17.0922 5.752 16.5582 5.162 17.2782 4.717 17.8882 4.507 18.5442 4.515 18.6782 4.939 18.5622 5.408 18.3062 5.612M1.1362 6.84A13.5 13.5 0 0 1 4.1062 1.668C10.0432-.838 17.7002-.82 23.4402 3.8 19.8402 1.964 9.1922 .011 1.1342 6.84M.7902 13.207A13.3 13.3 0 0 1 .6832 8.934C4.8862 4.66 11.1752 1.85 17.7772 3.23 14.1642 3.24 5.5012 5.714 .7912 13.206M3.0392 18.466A13.3 13.3 0 0 1 1.3502 15.261C3.8502 9.968 8.6722 5.357 15.1502 4.353 11.9262 5.569 5.2052 10.515 3.0382 18.466M7.1182 22.236A13.4 13.4 0 0 1 4.4152 20.116C5.2782 14.519 8.6962 8.67 14.1652 5.633A3.3 3.3 0 0 0 13.6102 7.656C10.4232 10.887 7.2572 15.906 7.1172 22.236M12.1742 24A14 14 0 0 1 9.0672 23.203C9.1032 18.137 10.7452 12.123 13.7272 8.435 13.8922 9.081 14.2072 9.745 14.7142 10.409 17.0742 7.633 19.7962 5.669 23.1772 4.801 18.5672 6.551 11.3942 12.133 12.1742 24"
        />
      </svg>
    </div>
  );
}

/**
 * Official Emirates Logo
 * Authentic Arabic calligraphy emblem from soaring-symbols on signature Emirates crimson red (#D71921).
 */
export function EmiratesLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-white/20 select-none bg-[#D71921]",
        className
      )}
      title="Emirates"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[72%] h-[72%]"
      >
        <title>Emirates</title>
        <path
          fill="#FFFFFF"
          d="m6.247 15.56-1.386 1.385c.945.945 1.26 1.386 1.323 1.827.063-.063 1.323-1.134 1.323-1.512 0-.567-.378-.756-1.26-1.7m-3.15-2.458h-.755s.756.441.756 1.45v3.4c0 2.205 1.826 4.284 4.031 4.284h1.827c1.134 0 1.512-.252 2.142-.882l.692-.693c.378-.44.82-.755.82-1.952v-1.134c0-.945-.568-1.386-.82-1.638l-.63-.63v2.268s.441.504.693.63c.945.756.19 2.078-.692 2.078H7.066c-1.89-.063-3.402-1.637-3.465-3.527v-1.827c0-1.827-.503-1.827-.503-1.827m5.92 2.457-1.385 1.386c.945.945 1.26 1.386 1.323 1.827.063-.063 1.323-1.134 1.323-1.512 0-.567-.378-.82-1.26-1.7M11.853 0l-.944.945c-.378.378-.252 1.134.504 1.89v1.89c0 .188-.19.377-.19.377S10.09 4.094 9.083 4.094H7.57c-.945 0-1.7.882-1.827.945-.504.504-.504 1.45-.126 1.89L6.688 8s-.252-1.7 0-2.835c.063-.252.378-.567.693-.567l2.457 1.89-2.835 2.96c-.126.127-.504.379-.882.379-.44 0-.63-.252-.819-.504v1.386c0 .44.63.945 1.197.945h3.78c.252 0 .567-.063.819-.315l1.26-1.26c.188-.19.251-.441.251-.756V7.874c0-1.386-1.07-2.457-1.07-2.457s.251-.189.251-.756V3.213s.441.44.504.63l.82-.82c.377-.377-.253-1.07-.505-1.385C11.853.818 11.853 0 11.853 0M7.13 9.953c.378-.19.441-.315.756-.693l2.394-2.52s1.322 1.386 1.763 2.142c.19.378.441 1.07-.692 1.07H7.13M3.915 7.056h-.692c.44.252.755 1.008.755 1.449v2.772c0 .755.567 3.464 3.024 3.464h7.118v4.536c0 .755-.252 1.196-.44 1.385l-1.072 1.008h.504l1.953-1.763c.378-.441.819-.882.819-2.268V14.74l.819-.819 1.386-1.323c0 1.134.567 1.638 1.07 1.638a1.26 1.26 0 0 0 .756-.315l1.26-1.197c.567-.567.882-2.33-.504-2.33-.882 0-1.89 1.26-1.952 1.386-.315-.19-.567-.63-.567-.63v1.07c-.126.19-.693.63-1.134.63h-1.134v-1.07c0-.504.189-1.071.44-1.323l1.072-1.008h-.504l-2.142 1.953c-.378.44-.63 1.26-.63 1.448H6.058c-1.008 0-1.638-1.007-1.638-1.826v-2.08c0-1.7-.44-1.889-.504-1.889m16.315 6.047c-.189 0-.378-.063-.63-.252-.251-.189-.692-.819-.692-.819.126-.125.504-.251.818-.251.252 0 .504.063.567.189.441.566.378 1.133-.063 1.133M16.893 0 14.75 1.953c-.126.126-.63.882-.63 1.764v5.606c0 .378-.252.945-.44 1.134l-1.072 1.008h.504l2.016-1.827c.252-.252.756-.882.756-1.953V2.331c0-.82.378-1.26.567-1.45L17.397 0h-.504m.315 14.362v2.205l.756.819c.63.63.567 1.827-1.323 3.653a3.78 3.78 0 0 1-2.583 1.197h-3.401L12.672 24h1.386c1.386 0 2.646-.567 3.465-1.449.756-.819 1.197-1.89 1.134-3.023V16.63c0-1.008-.63-1.575-.756-1.7-.126 0-.693-.568-.693-.568"
        />
      </svg>
    </div>
  );
}

/**
 * Official British Airways Logo
 * Authentic Speedmark Ribbon on crisp white background.
 */
export function BritishAirwaysLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-black/10 select-none bg-white",
        className
      )}
      title="British Airways"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[78%] h-[78%]"
      >
        <title>British Airways</title>
        <path
          fill="url(#ba-speedmark-grad)"
          d="M22.348 11.207c-.677.675-2.146 1.254-2.868 1.526-.987.371-1.425.502-1.977.683-.625.202-1.876.582-1.876.582 2.591.774 4.415 1.008 4.415 1.008s.851-.263 2.198-.985c.73-.371 1.089-.621 1.345-.861.095-.086.339-.34.4-.667.004-.024.015-.085.015-.147 0 0 0-.043-.003-.08-.001-.044-.01-.073-.01-.073s-.014-.077-.033-.132a.87.87 0 0 0-.238-.33c-.09-.073-.246-.256-.811-.455-.192-.067-.503-.129-.503-.129z"
        />
        <path
          fill="#CE210F"
          d="M24 12.328s-.003-.072-.022-.133a.527.527 0 0 0-.074-.161 1.396 1.396 0 0 0-.191-.226 1.857 1.857 0 0 0-.227-.177c-.354-.232-.81-.362-1.213-.418-.625-.083-1.343-.068-1.411-.07-.231-.004-1.722.009-2.106.016-1.702.034-3.785.039-4.33.039-5.635.025-8.087-.096-10.816-.644-2.322-.461-3.61-.9-3.61-.9 2.047-.07 13.998-.567 16.178-.626 1.428-.04 2.44-.049 3.252-.002a10.9 10.9 0 0 1 1.289.14 6.22 6.22 0 0 1 1.062.288c.485.18.894.44 1.096.707 0 0 .06.062.141.17.091.126.196.283.232.34.296.448.436.73.484.829.054.103.1.21.145.315.044.104.062.167.077.21.032.11.04.211.04.233z"
        />
        <defs>
          <linearGradient
            id="ba-speedmark-grad"
            x1="247.692"
            y1="6.093"
            x2="234.438"
            y2="29.012"
            gradientUnits="userSpaceOnUse"
            gradientTransform="matrix(.22878 0 0 .22878 -35.182 8.994)"
          >
            <stop stopColor="#e9eaf6" />
            <stop offset=".07" stopColor="#c7cbe8" />
            <stop offset=".181" stopColor="#96a0d1" />
            <stop offset=".277" stopColor="#7183c0" />
            <stop offset=".353" stopColor="#5972b6" />
            <stop offset=".4" stopColor="#506cb3" />
            <stop offset=".9" stopColor="#2e5c99" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

/**
 * Official Lufthansa Logo
 * Encircled flying crane emblem from soaring-symbols on Lufthansa deep navy (#05164D).
 */
export function LufthansaLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-[#FFAF00]/25 select-none bg-[#05164D]",
        className
      )}
      title="Lufthansa"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Lufthansa</title>
        <path
          fill="#FFAF00"
          d="M24 12c0-6.648-5.352-12-12-12C5.376 0 0 5.352 0 12c0 6.624 5.376 12 12 12 6.648 0 12-5.376 12-12zm-.864 0c0 6.12-4.992 11.136-11.136 11.136C5.88 23.136.864 18.121.864 12 .864 5.856 5.88.864 12 .864 18.144.864 23.136 5.856 23.136 12Zm-6.888-.72c-.264 0-.6 0-1.032.024l.312-.528h.504c1.8 0 3.144.096 4.368.312l.552-.528c-1.368-.24-3.024-.384-4.704-.384h-.408l.264-.504h.456a26.1 26.1 0 0 1 4.872.432l.576-.552c-1.728-.336-3.576-.503-5.568-.503-.85.002-1.698.042-2.544.12-.96 2.063-2.496 3.264-4.224 3.24-.672-.025-1.513-.312-2.592-.889l-1.008-.576.312-.288 2.328 1.008.504-.384-4.704-2.136-.72.552L2.112 9l.024.696c2.256 1.032 3.192 1.608 5.568 3.312 3.096 2.208 5.856 3.408 9.696 4.176l1.008-.96h-.24c-2.544 0-4.824-.84-6.144-2.256 1.104-.672 2.471-.983 4.368-.983.504 0 1.224.047 1.896.119l.576-.552a22.257 22.257 0 0 0-4.536-.096l.432-.528a27.43 27.43 0 0 1 1.536-.048c1.272 0 2.112.048 3.072.192l.552-.528c-1.008-.167-2.4-.264-3.672-.264Z"
        />
      </svg>
    </div>
  );
}

/**
 * Official Saudia Logo
 * Crossed scimitars & date palm emblem from soaring-symbols on rich green (#0A6937).
 */
export function SaudiaLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-[#C29B38]/30 select-none bg-[#0A6937]",
        className
      )}
      title="Saudia"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Saudia</title>
        <path
          fill="#FFFFFF"
          d="M13.0293 14.2735c-.021.0119-.0417.0243-.0626.0366.716.4112 1.418.8497 2.1325 1.262.4268.2463.8565.4876 1.2878.7262l-.6383.7073-.7111-.4511c-.8226-.522-1.6477-1.0374-2.4819-1.5385l-.215 5.758 3.4058-3.7638c.0283.0184.8554.5513 1.371.6675 1.4673.3306 1.8903.056 2.8921-.1527-1.0877-.0805-1.9005-.1906-3.2396-.9833-.224-.1321-.3586-.2318-.377-.2458l4.0447-4.4695c-1.1607.04-2.356.126-3.4449.5554-1.3912.4764-2.691 1.175-3.9635 1.8917zm.0914-4.9838s.4034-1.4258.0125-2.8742c.3268.2677.7162.6568 1.0188 1.1701.4244.7202.5412 1.2738.5412 1.2738s.1769-.8474-.0994-1.6102c-.0908-.2503-.3152-.9109-.7688-1.3414a5.345 5.345 0 0 1 1.2083.7733c.7284.6178 1.1608 1.1717 1.1608 1.1717s-.1365-.9486-.6694-1.627c-.6117-.7791-1.4417-1.0875-2.0342-1.2166.3697-.0488.8023-.0527 1.2688.056.9466.2205 1.5772.7088 1.5772.7088s-.565-.8898-1.4944-1.2995c-.6906-.3044-1.3667-.3082-1.8968-.2282.0426-.085.097-.1617.1663-.2255.163-.1499.3462-.2365.3462-.2365s-.3924-.0986-.7331.0296c-.176.0663-.3144.1634-.419.2555a2.8411 2.8411 0 0 0-.0562-.2998c-.0403-.1637-.233-.5139-.2495-.5437-.0165.0298-.2094.38-.2496.5437a2.875 2.875 0 0 0-.0562.2998c-.1045-.0921-.243-.1892-.4189-.2555-.3409-.1282-.7333-.0296-.7333-.0296s.1834.0866.3462.2365c.0696.0638.124.1405.1665.2255-.53-.08-1.2064-.0762-1.897.2282-.9292.4097-1.4942 1.2995-1.4942 1.2995s.6306-.4883 1.5772-.7088c.4663-.1087.8991-.1048 1.2687-.056-.5925.129-1.4224.4375-2.0343 1.2167-.5327.6783-.6692 1.6269-.6692 1.6269s.4324-.5539 1.1607-1.1717a5.3497 5.3497 0 0 1 1.2084-.7733c-.4536.4305-.6782 1.0911-.769 1.3414-.2762.7628-.0992 1.6102-.0992 1.6102s.1166-.5536.5412-1.2738c.3025-.5133.692-.9024 1.0187-1.17-.3908 1.4483.0126 2.8741.0126 2.8741s.2445-1.0973.6125-2.0282c.1566-.396.3361-.695.5082-.9192.1721.2241.3517.5231.5082.9192.368.9309.6125 2.0282.6125 2.0282zm10.767-1.5273-11.1448 2.234-.1358 3.6418c1.4734-.7147 2.9731-1.4255 4.5816-1.7775 1.074-.235 2.1665-.2263 3.249-.0343l3.5376-3.90"
        />
      </svg>
    </div>
  );
}

/**
 * Official Air France Logo
 * Iconic dynamic red accent slash on crisp white background.
 */
export function AirFranceLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-black/10 select-none bg-white",
        className
      )}
      title="Air France"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Air France</title>
        <path
          fill="#ED1B2D"
          d="M13.763 3.787 5.178 16.398C4.048 18.057 2.214 19.656 0 19.826v.387h9.549c2.535 0 4.384-1.675 5.636-3.52L24 3.786H13.764z"
        />
      </svg>
    </div>
  );
}

/**
 * Official Japan Airlines (JAL) Logo
 * Sacred Tsurumaru (Red Crane) crest on crisp white background.
 */
export function JapanAirlinesLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-black/10 select-none bg-white",
        className
      )}
      title="Japan Airlines"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Japan Airlines</title>
        <path
          fill="#CC0000"
          d="M11.1381.0342a11.9956 11.9956 0 0 0-8.789 4.8388 9.3446 9.3446 0 0 0 1.3511 7.8206.014.014 0 1 1-.0219.0172A8.229 8.229 0 0 1 1.598 6.0554c0-.0152-.0116-.019-.0188-.0078A11.8789 11.8789 0 0 0 .3624 9.0653a8.7616 8.7616 0 0 0 2.421 5.3574.015.015 0 0 1-.0188.0234A7.1718 7.1718 0 0 1 .125 10.4023c0-.0152-.0195-.0152-.0203 0a12.1316 12.1316 0 0 0-.0578 2.6552 7.2198 7.2198 0 0 0 2.193 3.1536c.0159.0144.0003.0353-.0157.0265a6.5064 6.5064 0 0 1-1.954-1.7806c-.0072-.0112-.0204-.0074-.0172.0062a11.9956 11.9956 0 0 0 23.4805 0c0-.0136-.0092-.0174-.0172-.0062a6.5008 6.5008 0 0 1-1.9555 1.7806c-.0176.0088-.0316-.0121-.0156-.0265a7.223 7.223 0 0 0 2.196-3.1536h.0125a12.1284 12.1284 0 0 0-.0593-2.6552c0-.0152-.0171-.0152-.0203 0a7.1742 7.1742 0 0 1-2.6397 4.0438.015.015 0 0 1-.0187-.0234 8.7576 8.7576 0 0 0 2.4194-5.3574 11.8789 11.8789 0 0 0-1.2167-3.0177c-.008-.0112-.022-.0074-.0188.0078a8.2322 8.2322 0 0 1-2.079 6.6554.0145.0145 0 1 1-.0233-.0172 9.3422 9.3422 0 0 0 1.3526-7.8206A11.9956 11.9956 0 0 0 11.138.0342zm.0438.3108a7.7212 7.7212 0 0 1 6.2383 13.1733l-.0016.0016c-2.4535 2.3871-6.1174.8622-5.7448-2.0695.2863-2.26 3.0575-4.5112 5.156-5.7323a.016.016 0 0 0 0-.0266c-.2751-.2623-.8466-.8526-1.2136-1.2964a2.4127 2.4127 0 0 0-3.8549.0672l-6.0321.5591a.0188.0188 0 0 0 0 .0375l6.4663.3749c1.1468.0647 1.5207 1.1057.4155 1.943-4.1073 3.1133-4.8401 6.4075-3.9189 9.0186a.0171.0171 0 0 1-.0312.014 5.3045 5.3045 0 0 1-.8138-1.8758A7.7212 7.7212 0 0 1 11.1818.345ZM9.12 17.3357h1.6353l-.8746 2.2804a2.1952 2.1952 0 0 1-2.3382 1.262 5.3005 5.3005 0 0 1-1.1387-.1124l.2796-.7279c.7485.0872 1.3905.0216 1.6416-.6326zm3.8658 0h1.4635l.328 3.43h-1.6369l-.025-.678H11.638l-.5435.678h-1.351l2.7395-3.1754a.7005.7005 0 0 1 .503-.2546zm3.5456 0h1.6353l-1.0387 2.7037h2.079l-.2796.7263h-3.7112zm-3.4707.998-.8793 1.0965h.92z"
        />
      </svg>
    </div>
  );
}

/**
 * Official Qatar Airways Logo
 * Regal Arabian Oryx on Qatar deep burgundy (#662046).
 */
export function QatarAirwaysLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-white/20 select-none bg-[#662046]",
        className
      )}
      title="Qatar Airways"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Qatar Airways</title>
        <path
          fill="#FFFFFF"
          d="M22.848 1.62c-.11 0-.29.06-.416.109-.248.099-4.6 1.46-11.42 6.511-5.2 3.85-7.167 7.515-7.223 7.588-.064.082-.158.21-.06.315.119.132.29.296.667.058.367-.234.44-.363.487-.355.046.007.05.132-.031.289-.08.14-.419.47-.616.467-.073-.003-.05.037-.05.037a7.272 7.272 0 0 0 .877.9s.129.185.527.025a2.666 2.666 0 0 0 1.33-1.185 14.118 14.118 0 0 0 1.566-3.78s-.35.295-.642.176a1.532 1.532 0 0 1 .47-.771c.372-.315.53-.307.53-.307l.236-1.107a2.758 2.758 0 0 1 .445 2.219 2.202 2.202 0 0 0 .707-1.286s.566 1.757-.076 3.032a4.12 4.12 0 0 1-2.027 1.8c-.296.117-.198.186-.02.186a4.878 4.878 0 0 0 1.235-.262c.368-.131.58 0 .89.451.311.453 1.646 2.467 2.27 3.233a14.632 14.632 0 0 0 1.557 1.594 9.084 9.084 0 0 0 1.86-1.416c-.95-.084-1.573-.169-1.573-.282 0-.112.864-.219 2.12-.316.156-.18.297-.364.427-.547.123-.171.24-.354.355-.535-2.011-.104-3.61-.237-3.61-.383 0-.155 1.826-.294 4.04-.402a8.527 8.527 0 0 0 .398-.955c-2.568-.11-4.896-.262-4.896-.442s2.49-.34 5.173-.453c.072-.302.134-.612.182-.922-2.722-.11-5.273-.278-5.273-.46 0-.183 2.61-.35 5.367-.46.015-.272.014-.553.004-.838-3.965-.4-5.06-2.159-5.106-2.218a.142.142 0 0 1 .12-.239 3.853 3.853 0 0 0 1.593-.205c.721-.308.83-.691.83-.691a91.59 91.59 0 0 0-3.54-.137s-.136-.01-.136-.074c.005-.17.252-.32.252-.32 2.38-1.6 6.078-3.332 11.098-5.196.194-.074.26-.12.254-.207a.39.39 0 0 0-.06-.185c-.04-.05-.161-.05-.387.014-4.67 1.337-8.898 2.971-12.496 5.373-.106.059-.225-.089-.06-.19a34.922 34.922 0 0 1 4.245-2.56 59.27 59.27 0 0 1 7.412-4.198c.317-.136.357-.18.367-.261a.241.241 0 0 0-.093-.211c-.016-.016-.044-.022-.08-.022z"
        />
      </svg>
    </div>
  );
}

/**
 * Official Delta Air Lines Logo
 * 3D Red Widget on crisp white background.
 */
export function DeltaAirLinesLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-black/10 select-none bg-white",
        className
      )}
      title="Delta Air Lines"
    >
      <svg
        role="img"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Delta Air Lines</title>
        <path fill="#98002E" d="M23.116 19.658 12 14.223V2.27zM24 21.73l-12-5.142v5.142z" />
        <path fill="#E31837" d="M.884 19.658 12 2.27v11.954zM0 21.73h12v-5.143z" />
      </svg>
    </div>
  );
}

/**
 * Custom Voya Airways Charter Logo
 * Terracotta aerodynamic insignia on midnight slate (#18282A).
 */
export function VoyaAirwaysLogo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-[#C86D51]/30 select-none bg-[#18282A]",
        className
      )}
      title="Voya Airways"
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        <title>Voya Airways</title>
        <g fill="#C86D51" transform="translate(14, 14) scale(0.72)">
          <path d="M50 10 L15 55 L35 55 L50 35 L65 55 L85 55 Z" />
          <path d="M50 42 L25 80 L38 80 L50 64 L62 80 L75 80 Z" fillOpacity="0.8" />
          <circle cx="50" cy="24" r="4" fill="#E4C1B7" />
        </g>
      </svg>
    </div>
  );
}

function isUsableLogoUrl(url?: string): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    const isHttp = parsed.protocol === "https:" || parsed.protocol === "http:";
    const isPlaceholder = /(^|\.)example\.(com|org|net)$/i.test(parsed.hostname);
    return isHttp && !isPlaceholder;
  } catch {
    return false;
  }
}

const localLogoStyles: Record<string, string> = {
  "/images/airlines/MS.svg": "border-[#CFA052]/30 bg-[#002855]",
  "/images/airlines/EK.svg": "border-white/20 bg-[#D71921]",
  "/images/airlines/LH.svg": "border-[#FFAF00]/25 bg-[#05164D]",
};

function ImageCandidateChain({
  sources,
  alt,
  className,
  fallback,
}: {
  sources: string[];
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}) {
  const [failedCount, setFailedCount] = useState(0);
  const activeSrc = sources[failedCount];

  if (!activeSrc) {
    return <>{fallback}</>;
  }

  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border select-none",
        localLogoStyles[activeSrc] ?? "border-black/10 bg-white p-1.5",
        className
      )}
      title={alt}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={activeSrc}
        alt={alt}
        className="w-full h-full object-contain"
        onError={() => setFailedCount((n) => n + 1)}
        loading="lazy"
      />
    </div>
  );
}

/**
 * Geometric Compass Medallion Fallback (rendered only when no vector or CDN logo resolves)
 */
function CompassMonogram({
  displayCode,
  airlineName,
  className,
}: {
  displayCode: string;
  airlineName?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-none rounded-br-[10px] overflow-hidden border border-[#C86D51]/30 select-none bg-[#18282A]",
        className
      )}
      title={airlineName || displayCode}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <circle cx="50" cy="46" r="26" stroke="#C86D51" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="50" cy="18" r="2" fill="#C86D51" />
        <circle cx="50" cy="74" r="2" fill="#C86D51" />
        <circle cx="22" cy="46" r="2" fill="#C86D51" />
        <circle cx="78" cy="46" r="2" fill="#C86D51" />
        <text
          x="50"
          y="53"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="var(--font-sans), sans-serif"
          fontSize={displayCode.length > 2 ? "18" : "22"}
          fontWeight="800"
          letterSpacing="0.5"
        >
          {displayCode}
        </text>
      </svg>
    </div>
  );
}

/**
 * Universal Dynamic Airline Logo:
 * soaring-symbols SVG (/airline-assets/[code]) -> Kiwi CDN PNG -> Compass Monogram.
 */
export function DynamicAirlineLogo({
  airlineName = "",
  iataCode = "FL",
  className,
}: {
  airlineName?: string;
  iataCode?: string;
  className?: string;
}) {
  const displayCode = (iataCode || "FL").slice(0, 3).toUpperCase();
  const primaryQuery = (iataCode || airlineName || "").trim();
  const sources: string[] = [];

  if (primaryQuery) {
    const nameParam = airlineName ? `?name=${encodeURIComponent(airlineName.trim())}` : "";
    sources.push(`/airline-assets/${encodeURIComponent(primaryQuery)}${nameParam}`);
  }
  if (iataCode && iataCode.length >= 2) {
    sources.push(`https://images.kiwi.com/airlines/64/${displayCode}.png`);
  }

  return (
    <ImageCandidateChain
      key={sources.join("|")}
      sources={sources}
      alt={airlineName || displayCode}
      className={className}
      fallback={
        <CompassMonogram
          displayCode={displayCode}
          airlineName={airlineName}
          className={className}
        />
      }
    />
  );
}

function renderCuratedCarrier(carrier: string, className?: string): React.ReactNode | null {
  switch (carrier) {
    case "EGYPTAIR":
      return <EgyptAirLogo className={className} />;
    case "EMIRATES":
      return <EmiratesLogo className={className} />;
    case "BRITISH_AIRWAYS":
      return <BritishAirwaysLogo className={className} />;
    case "LUFTHANSA":
      return <LufthansaLogo className={className} />;
    case "SAUDIA":
      return <SaudiaLogo className={className} />;
    case "AIR_FRANCE":
      return <AirFranceLogo className={className} />;
    case "JAL":
      return <JapanAirlinesLogo className={className} />;
    case "QATAR":
      return <QatarAirwaysLogo className={className} />;
    case "DELTA":
      return <DeltaAirLinesLogo className={className} />;
    case "VOYA":
      return <VoyaAirwaysLogo className={className} />;
    default:
      return null;
  }
}

/**
 * Universal Airline Logo Component
 * Resolves backend custom logoUrl -> curated brand badge -> soaring-symbols SVG -> CDN -> monogram.
 */
export function AirlineLogo({
  airlineName = "",
  iataCode = "",
  logoUrl,
  className,
}: AirlineLogoProps) {
  const carrier = identifyCarrier(airlineName, iataCode);
  const curated = renderCuratedCarrier(carrier, className);

  const fallbackElement = curated ?? (
    <DynamicAirlineLogo airlineName={airlineName} iataCode={iataCode} className={className} />
  );

  if (isUsableLogoUrl(logoUrl)) {
    return (
      <ImageCandidateChain
        key={logoUrl}
        sources={[logoUrl]}
        alt={airlineName || iataCode || "Airline"}
        className={className}
        fallback={fallbackElement}
      />
    );
  }

  return <>{fallbackElement}</>;
}
