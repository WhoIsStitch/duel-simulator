--Boogie Down Dance Floor
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--Activate: you can add 1 "Boogie Down" monster from your Deck to your hand
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_TOHAND+CATEGORY_SEARCH)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetCountLimit(1,id,EFFECT_COUNT_CODE_OATH)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
	--1+ Boogie Tokens: cannot be destroyed by battle
	local e2=Effect.CreateEffect(c)
	e2:SetType(EFFECT_TYPE_FIELD)
	e2:SetCode(EFFECT_INDESTRUCTABLE_BATTLE)
	e2:SetRange(LOCATION_FZONE)
	e2:SetTargetRange(LOCATION_MZONE,0)
	e2:SetTarget(s.prtg)
	e2:SetCondition(s.tokens(1))
	e2:SetValue(1)
	c:RegisterEffect(e2)
	--2+: cannot be destroyed by your opponent's card effects
	local e3=e2:Clone()
	e3:SetCode(EFFECT_INDESTRUCTABLE_EFFECT)
	e3:SetCondition(s.tokens(2))
	e3:SetValue(aux.indoval)
	c:RegisterEffect(e3)
	--3+: your opponent cannot target them with card effects
	local e4=e2:Clone()
	e4:SetCode(EFFECT_CANNOT_BE_EFFECT_TARGET)
	e4:SetProperty(EFFECT_FLAG_IGNORE_IMMUNE)
	e4:SetCondition(s.tokens(3))
	e4:SetValue(aux.tgoval)
	c:RegisterEffect(e4)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE,CARD_BOOGIE_BOOGEYMAN}
function s.thfilter(c)
	return c:IsSetCard(SET_BOOGIE_DOWN) and c:IsMonster() and c:IsAbleToHand()
end
function s.activate(e,tp)
	if not e:GetHandler():IsRelateToEffect(e) then return end
	if Duel.IsExistingMatchingCard(s.thfilter,tp,LOCATION_DECK,0,1,nil) and Duel.SelectYesNo(tp,aux.Stringid(id,0)) then
		Boogie.Search(tp,s.thfilter)
	end
end
--Boogeyman is unaffected by this card
function s.prtg(e,c)
	return c:IsSetCard(SET_BOOGIE_DOWN) and not c:IsCode(CARD_BOOGIE_BOOGEYMAN)
end
function s.tokens(n)
	return function() return Boogie.TokenCount()>=n end
end
